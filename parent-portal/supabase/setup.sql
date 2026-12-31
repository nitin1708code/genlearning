-- Run once in a NEW dedicated Supabase project's SQL editor.
-- No changes to existing MySQL or other Supabase projects.
begin;
create schema if not exists portal_private;
revoke all on schema portal_private from public, anon;
grant usage on schema portal_private to authenticated;

create table public.portal_profiles (
 id uuid primary key references auth.users(id),
 name text not null check (length(name) between 1 and 120),
 role text not null default 'parent' check (role in ('parent','admin')),
 active boolean not null default true
);
create table public.portal_students (
 id uuid primary key default gen_random_uuid(),
 admission_code text not null unique check (length(trim(admission_code)) between 1 and 40),
 name text not null check (length(trim(name)) between 1 and 120),
 grade text not null check (length(trim(grade)) between 1 and 30),
 board text not null check (length(trim(board)) between 1 and 50),
 batch text not null check (length(trim(batch)) between 1 and 80),
 created_at timestamptz not null default now()
);
create table public.portal_guardians (
 user_id uuid not null references public.portal_profiles(id),
 student_id uuid not null references public.portal_students(id),
 verified_by uuid not null references public.portal_profiles(id),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 primary key(user_id,student_id)
);
create index portal_guardians_student on public.portal_guardians(student_id);
create index portal_guardians_verifier on public.portal_guardians(verified_by);
create table public.portal_conversations (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.portal_students(id),
 creator_id uuid not null references public.portal_profiles(id),
 subject text not null check (length(trim(subject)) between 1 and 120),
 question text not null check (length(trim(question)) between 1 and 4000),
 status text not null default 'submitted' check (status in ('submitted','answered','resolved')),
 request_id uuid not null,
 created_at timestamptz not null default now(),
 unique(creator_id,request_id)
);
create index portal_conversations_child on public.portal_conversations(student_id,created_at desc);
create table public.portal_messages (
 id uuid primary key default gen_random_uuid(),
 conversation_id uuid not null references public.portal_conversations(id),
 author_id uuid not null references public.portal_profiles(id),
 name text not null,
 body text not null check(length(trim(body)) between 1 and 4000),
 request_id uuid not null,
 created_at timestamptz not null default now(),
 unique(author_id,request_id)
);
create index portal_messages_thread on public.portal_messages(conversation_id,created_at);
create index portal_messages_author_date on public.portal_messages(author_id,created_at);

-- User-editable Auth metadata may provide a display name, never permissions.
create function portal_private.on_user_created() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.portal_profiles(id,name)
 values(new.id,left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'),''),'Parent'),120));
 return new;
end $$;
revoke all on function portal_private.on_user_created() from public, anon, authenticated;
create trigger portal_auth_profile after insert on auth.users
for each row execute function portal_private.on_user_created();
insert into public.portal_profiles(id,name)
select id,left(coalesce(nullif(trim(raw_user_meta_data->>'name'),''),'Parent'),120) from auth.users;

-- Definer helpers are isolated from the Data API and inspect current database
-- permissions on every request, so suspension/link revocation is immediate.
create function portal_private.active_user() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.portal_profiles where id=auth.uid() and active)
$$;
create function portal_private.admin_user() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.portal_profiles where id=auth.uid() and active and role='admin')
$$;
create function portal_private.child_allowed(child uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select portal_private.active_user() and (portal_private.admin_user() or exists(
 select 1 from public.portal_guardians where user_id=auth.uid() and student_id=child and active))
$$;
revoke all on function portal_private.active_user(),portal_private.admin_user(),portal_private.child_allowed(uuid) from public,anon;
grant execute on function portal_private.active_user(),portal_private.admin_user(),portal_private.child_allowed(uuid) to authenticated;

alter table public.portal_profiles enable row level security;
alter table public.portal_students enable row level security;
alter table public.portal_guardians enable row level security;
alter table public.portal_conversations enable row level security;
alter table public.portal_messages enable row level security;
revoke all on public.portal_profiles,public.portal_students,public.portal_guardians,public.portal_conversations,public.portal_messages from anon,authenticated;
grant select on public.portal_profiles,public.portal_students,public.portal_guardians,public.portal_conversations,public.portal_messages to authenticated;
create policy portal_profile_read on public.portal_profiles for select to authenticated
 using (portal_private.active_user() and (id=(select auth.uid()) or portal_private.admin_user()));
create policy portal_student_read on public.portal_students for select to authenticated
 using (portal_private.child_allowed(id));
create policy portal_guardian_read on public.portal_guardians for select to authenticated
 using (portal_private.active_user() and (user_id=(select auth.uid()) or portal_private.admin_user()));
create policy portal_conversation_read on public.portal_conversations for select to authenticated
 using (portal_private.active_user() and (portal_private.admin_user() or (creator_id=(select auth.uid()) and portal_private.child_allowed(student_id))));
create policy portal_message_read on public.portal_messages for select to authenticated
 using (exists(select 1 from public.portal_conversations c where c.id=conversation_id));

create function portal_private.add_student(payload jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare guardian uuid; student uuid;
begin
 if not portal_private.admin_user() then raise exception 'Administrator access required' using errcode='42501'; end if;
 select u.id into guardian from auth.users u join public.portal_profiles p on p.id=u.id
 where lower(u.email)=lower(trim(payload->>'email')) and p.active and u.email_confirmed_at is not null;
 if guardian is null then raise exception 'Create and confirm the guardian account in Supabase Auth first'; end if;
 insert into public.portal_students(admission_code,name,grade,board,batch)
 values(trim(payload->>'admission_code'),trim(payload->>'name'),trim(payload->>'grade'),trim(payload->>'board'),trim(payload->>'batch'))
 returning id into student;
 insert into public.portal_guardians(user_id,student_id,verified_by) values(guardian,student,auth.uid());
 return student;
end $$;
create function portal_private.write_question(child uuid,topic text,question_text text,request_key uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not portal_private.child_allowed(child) then raise exception 'Student unavailable' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select id into result from public.portal_conversations where creator_id=auth.uid() and request_id=request_key;
 if result is not null then return result; end if;
 if (select count(*) from public.portal_conversations where creator_id=auth.uid() and created_at>now()-interval '1 minute')>=15 then raise exception 'Please wait before sending more questions'; end if;
 insert into public.portal_conversations(student_id,creator_id,subject,question,request_id)
 values(child,auth.uid(),trim(topic),trim(question_text),request_key) returning id into result;
 return result;
end $$;
create function portal_private.write_reply(thread uuid,reply_text text,request_key uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare c public.portal_conversations; result uuid; author_name text;
begin
 if not portal_private.active_user() then raise exception 'Account unavailable' using errcode='42501'; end if;
 select * into c from public.portal_conversations where id=thread for update;
 if c.id is null or not (portal_private.admin_user() or (c.creator_id=auth.uid() and portal_private.child_allowed(c.student_id))) then
 raise exception 'Conversation unavailable' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select id into result from public.portal_messages where author_id=auth.uid() and request_id=request_key;
 if result is not null then return result; end if;
 if (select count(*) from public.portal_messages where author_id=auth.uid() and created_at>now()-interval '1 minute')>=15 then raise exception 'Please wait before sending more replies'; end if;
 select name into author_name from public.portal_profiles where id=auth.uid();
 insert into public.portal_messages(conversation_id,author_id,name,body,request_id)
 values(thread,auth.uid(),author_name,trim(reply_text),request_key) returning id into result;
 update public.portal_conversations set status=case when portal_private.admin_user() then 'answered' else 'submitted' end where id=thread;
 return result;
end $$;
revoke all on function portal_private.add_student(jsonb),portal_private.write_question(uuid,text,text,uuid),portal_private.write_reply(uuid,text,uuid) from public,anon;
grant execute on function portal_private.add_student(jsonb),portal_private.write_question(uuid,text,text,uuid),portal_private.write_reply(uuid,text,uuid) to authenticated;
-- Public entry points retain invoker privileges. Every private writer above
-- validates the authenticated identity before accessing privileged data.
create function public.portal_add_student(payload jsonb) returns uuid language sql security invoker set search_path='' as $$
 select portal_private.add_student(payload)
$$;
create function public.portal_write_question(child uuid,topic text,question_text text,request_key uuid) returns uuid language sql security invoker set search_path='' as $$
 select portal_private.write_question(child,topic,question_text,request_key)
$$;
create function public.portal_write_reply(thread uuid,reply_text text,request_key uuid) returns uuid language sql security invoker set search_path='' as $$
 select portal_private.write_reply(thread,reply_text,request_key)
$$;
revoke all on function public.portal_add_student(jsonb),public.portal_write_question(uuid,text,text,uuid),public.portal_write_reply(uuid,text,uuid) from public,anon;
grant execute on function public.portal_add_student(jsonb),public.portal_write_question(uuid,text,text,uuid),public.portal_write_reply(uuid,text,uuid) to authenticated;
commit;
