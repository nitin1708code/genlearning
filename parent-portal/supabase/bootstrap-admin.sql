-- Optional one-time first-admin setup. Run AFTER setup.sql and BEFORE creating
-- the first Auth account. Replace YOUR_ADMIN_EMAIL with the owner's verified email.
-- This never creates an Auth user or sets a password.
begin;
create table portal_private.admin_bootstrap (
 singleton boolean primary key default true check(singleton),
 email text not null,
 consumed_by uuid references auth.users(id),
 consumed_at timestamptz
);
alter table portal_private.admin_bootstrap enable row level security;
revoke all on portal_private.admin_bootstrap from public,anon,authenticated;
insert into portal_private.admin_bootstrap(singleton,email)
values(true,lower('YOUR_ADMIN_EMAIL'));

create function portal_private.activate_first_admin() returns trigger
language plpgsql security definer set search_path='' as $$
declare pending portal_private.admin_bootstrap;
begin
 if new.email_confirmed_at is null then return new; end if;
 select * into pending from portal_private.admin_bootstrap where singleton for update;
 if pending.consumed_at is not null or pending.email is null
    or lower(new.email) is distinct from pending.email then return new; end if;
 if exists(select 1 from public.portal_profiles where role='admin') then return new; end if;
 update public.portal_profiles set role='admin',name='Academy Admin' where id=new.id;
 if not found then raise exception 'Portal profile must exist before first administrator activation'; end if;
 update portal_private.admin_bootstrap set consumed_by=new.id,consumed_at=now() where singleton;
 return new;
end $$;
revoke all on function portal_private.activate_first_admin() from public,anon,authenticated;
-- AFTER triggers run alphabetically: the profile trigger runs before this one.
create trigger zz_portal_first_admin after insert or update of email_confirmed_at on auth.users
for each row execute function portal_private.activate_first_admin();
commit;
