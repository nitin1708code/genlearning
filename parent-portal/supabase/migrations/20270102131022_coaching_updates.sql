create table public.portal_announcements (
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(trim(title)) between 1 and 160),
 body text not null check(length(trim(body)) between 1 and 6000),
 category text not null default 'Announcement' check(category in ('Announcement','Schedule','Holiday','Exam')),
 grade text check(grade is null or length(trim(grade)) between 1 and 30),
 batch text check(batch is null or length(trim(batch)) between 1 and 80),
 status text not null default 'draft' check(status in ('draft','published')),
 deleted_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 published_at timestamptz,
 check(batch is null or grade is not null)
);
create index portal_announcements_feed on public.portal_announcements(published_at desc) where status='published' and deleted_at is null;
alter table public.portal_announcements enable row level security;
revoke all on public.portal_announcements from anon,authenticated;
grant select,insert,update on public.portal_announcements to authenticated;
create policy announcement_admin_read on public.portal_announcements for select to authenticated using ((select portal_private.admin_user()));
create policy announcement_parent_read on public.portal_announcements for select to authenticated using (
 (select portal_private.active_user()) and status='published' and deleted_at is null and exists (
 select 1 from public.portal_students s join public.portal_guardians g on g.student_id=s.id
 where g.user_id=(select auth.uid()) and g.active
 and (portal_announcements.grade is null or portal_announcements.grade=s.grade)
 and (portal_announcements.batch is null or portal_announcements.batch=s.batch))
);
create policy announcement_admin_insert on public.portal_announcements for insert to authenticated with check ((select portal_private.admin_user()));
create policy announcement_admin_update on public.portal_announcements for update to authenticated using ((select portal_private.admin_user())) with check ((select portal_private.admin_user()));
create function portal_private.stamp_announcement() returns trigger language plpgsql set search_path='' as $$
begin
 new.updated_at=now();
 if new.status='draft' then new.published_at=null;
 elsif TG_OP='INSERT' then new.published_at=now();
 elsif old.status='draft' then new.published_at=now();
 else new.published_at=old.published_at;
 end if;
 return new;
end $$;
revoke all on function portal_private.stamp_announcement() from public,anon,authenticated;
create trigger announcement_dates before insert or update on public.portal_announcements for each row execute function portal_private.stamp_announcement();
create function public.portal_student_updates(child uuid) returns setof public.portal_announcements
language sql stable security invoker set search_path='' as $$
 select a.* from public.portal_announcements a
 where a.status='published' and a.deleted_at is null and exists (
 select 1 from public.portal_students s where s.id=child
 and (a.grade is null or a.grade=s.grade) and (a.batch is null or a.batch=s.batch))
 order by a.published_at desc,a.id
$$;
revoke all on function public.portal_student_updates(uuid) from public,anon;
grant execute on function public.portal_student_updates(uuid) to authenticated;
