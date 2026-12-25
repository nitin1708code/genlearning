-- Run in a dedicated Supabase project SQL Editor.
-- Public menu photos; only the assigned cafe owner may upload into its folder.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('cafe-menu','cafe-menu',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create extension if not exists pgcrypto;
create table public.cafes (
 id uuid primary key default gen_random_uuid(), slug text unique not null check (slug ~ '^[a-z0-9-]+$'), name text not null,
 owner_id uuid not null references auth.users(id), radius_m integer not null default 100 check (radius_m between 10 and 2000),
 latitude double precision, longitude double precision, location_enabled boolean not null default false,
 phone_required boolean not null default false, trial_ends_at timestamptz, subscription_ends_at timestamptz,
 created_at timestamptz not null default now()
);
create table public.cafe_tables (
 id uuid primary key default gen_random_uuid(), cafe_id uuid not null references public.cafes(id) on delete cascade,
 number integer not null check (number between 1 and 300), unique(cafe_id,number)
);
create table public.menu_items (
 id uuid primary key default gen_random_uuid(), cafe_id uuid not null references public.cafes(id) on delete cascade,
 name text not null, description text not null default '', category text not null, price_paise integer not null check (price_paise >= 0),
 image_url text, available boolean not null default true, vegetarian boolean not null default true, created_at timestamptz not null default now()
);
create table public.orders (
 id uuid primary key default gen_random_uuid(), cafe_id uuid not null references public.cafes(id), table_id uuid not null references public.cafe_tables(id),
 status text not null default 'received' check (status in ('received','preparing','served','rejected')),
 total_paise integer not null check (total_paise >= 0), note text, phone text check (phone is null or phone ~ '^[0-9]{10}$'),
 offers_consent boolean not null default false, location_verification text not null check (location_verification in ('verified','unverified')),
 created_at timestamptz not null default now()
);
create table public.order_items (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 menu_item_id uuid not null references public.menu_items(id), name text not null, unit_paise integer not null, quantity integer not null check (quantity between 1 and 20)
);
create index orders_cafe_created on public.orders(cafe_id,created_at desc);
create index menu_items_cafe on public.menu_items(cafe_id);
alter table public.cafes enable row level security;
alter table public.cafe_tables enable row level security;
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
create policy owner_cafes on public.cafes for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_tables on public.cafe_tables for all to authenticated using (exists(select 1 from public.cafes c where c.id=cafe_id and c.owner_id=auth.uid())) with check (exists(select 1 from public.cafes c where c.id=cafe_id and c.owner_id=auth.uid()));
create policy owner_menu on public.menu_items for all to authenticated using (exists(select 1 from public.cafes c where c.id=cafe_id and c.owner_id=auth.uid())) with check (exists(select 1 from public.cafes c where c.id=cafe_id and c.owner_id=auth.uid()));
create policy owner_orders on public.orders for all to authenticated using (exists(select 1 from public.cafes c where c.id=cafe_id and c.owner_id=auth.uid())) with check (exists(select 1 from public.cafes c where c.id=cafe_id and c.owner_id=auth.uid()));
create policy owner_order_items on public.order_items for select to authenticated using (exists(select 1 from public.orders o join public.cafes c on c.id=o.cafe_id where o.id=order_id and c.owner_id=auth.uid()));
revoke all on public.cafes,public.cafe_tables,public.menu_items,public.orders,public.order_items from anon;
revoke all on public.cafes,public.cafe_tables,public.menu_items,public.orders,public.order_items from authenticated;
grant select on public.cafes,public.cafe_tables,public.menu_items,public.orders,public.order_items to authenticated;
grant insert on public.cafe_tables to authenticated;
grant update(name,radius_m,latitude,longitude,location_enabled,phone_required) on public.cafes to authenticated;
grant insert,update on public.menu_items to authenticated;
grant update(status) on public.orders to authenticated;
-- Customer menu and placement require narrow server endpoints. Do not expose these tables to anon.
create or replace function public.customer_menu(p_slug text, p_table integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.cafes; t public.cafe_tables; result jsonb;
begin
 select * into c from public.cafes where slug=p_slug;
 if c.id is null then raise exception 'Cafe not found'; end if;
 select * into t from public.cafe_tables where cafe_id=c.id and number=p_table;
 if t.id is null then raise exception 'Table not found'; end if;
 select jsonb_build_object('cafe',jsonb_build_object('name',c.name,'phoneRequired',c.phone_required,'locationEnabled',c.location_enabled,'radius',c.radius_m),
  'items',coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'description',m.description,'category',m.category,'price',m.price_paise/100.0,'image',m.image_url,'available',m.available,'veg',m.vegetarian)) filter(where m.id is not null),'[]'::jsonb))
 into result from public.menu_items m where m.cafe_id=c.id;
 return result;
end $$;
revoke all on function public.customer_menu(text,integer) from public;
grant execute on function public.customer_menu(text,integer) to anon,authenticated;

create or replace function public.place_cafe_order(p_slug text,p_table integer,p_items jsonb,p_note text,p_phone text,p_consent boolean,p_lat double precision,p_lng double precision)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.cafes; t public.cafe_tables; row_item jsonb; m public.menu_items; qty integer; sum_paise integer:=0; o public.orders; verified text:='unverified';
begin
 select * into c from public.cafes where slug=p_slug for update;
 if c.id is null then raise exception 'Cafe not found'; end if;
 if coalesce(c.subscription_ends_at,c.trial_ends_at, '-infinity'::timestamptz)<now() then raise exception 'Ordering is paused'; end if;
 select * into t from public.cafe_tables where cafe_id=c.id and number=p_table;
 if t.id is null then raise exception 'Table not found'; end if;
 if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Invalid bag'; end if;
 if jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>20 then raise exception 'Invalid bag'; end if;
 if p_phone is not null and p_phone !~ '^[0-9]{10}$' then raise exception 'Enter a 10-digit phone number'; end if;
 if c.phone_required and nullif(p_phone,'') is null then raise exception 'Phone number is required'; end if;
 if length(coalesce(p_note,''))>300 then raise exception 'Note is too long'; end if;
 if exists(select 1 from public.orders where table_id=t.id and created_at>now()-interval '30 seconds') then raise exception 'Please wait 30 seconds before ordering again'; end if;
 if c.location_enabled and p_lat is not null and p_lng is not null and c.latitude is not null and c.longitude is not null then
   if 6371000*2*asin(sqrt(power(sin(radians(p_lat-c.latitude)/2),2)+cos(radians(c.latitude))*cos(radians(p_lat))*power(sin(radians(p_lng-c.longitude)/2),2)))>c.radius_m then
     raise exception 'Order sirf cafe ke andar se ho sakta hai';
   end if;
   verified:='verified';
 end if;
 for row_item in select * from jsonb_array_elements(p_items) loop
   select * into m from public.menu_items where id=(row_item->>'id')::uuid and cafe_id=c.id and available;
   if m.id is null then raise exception 'An item is unavailable'; end if;
   qty:=(row_item->>'quantity')::integer;
   if qty<1 or qty>20 then raise exception 'Invalid quantity'; end if;
   sum_paise:=sum_paise+m.price_paise*qty;
 end loop;
 insert into public.orders(cafe_id,table_id,total_paise,note,phone,offers_consent,location_verification)
 values(c.id,t.id,sum_paise,nullif(p_note,''),nullif(p_phone,''),coalesce(p_consent,false),verified) returning * into o;
 for row_item in select * from jsonb_array_elements(p_items) loop
   select * into m from public.menu_items where id=(row_item->>'id')::uuid and cafe_id=c.id;
   insert into public.order_items(order_id,menu_item_id,name,unit_paise,quantity) values(o.id,m.id,m.name,m.price_paise,(row_item->>'quantity')::integer);
 end loop;
 return jsonb_build_object('id',o.id,'total',sum_paise/100.0,'status',o.status,'verification',verified);
end $$;
revoke all on function public.place_cafe_order(text,integer,jsonb,text,text,boolean,double precision,double precision) from public;
grant execute on function public.place_cafe_order(text,integer,jsonb,text,text,boolean,double precision,double precision) to anon,authenticated;

create policy cafe_menu_owner_insert on storage.objects for insert to authenticated with check (bucket_id='cafe-menu' and exists(select 1 from public.cafes c where c.id::text=(storage.foldername(storage.objects.name))[1] and c.owner_id=auth.uid()));
