-- Run AFTER adding the administrator in Authentication > Users.
-- Replace the email. This never sets or exposes a password.
update public.portal_profiles
set role='admin', name='Nitin Kumar'
where id = (select id from auth.users where lower(email)=lower('YOUR_ADMIN_EMAIL'));

-- Confirm that exactly the intended account has admin access.
select p.id,p.name,p.role,p.active,u.email
from public.portal_profiles p join auth.users u on u.id=p.id
where p.role='admin';
