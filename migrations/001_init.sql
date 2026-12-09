create table if not exists drivers (
  id uuid primary key,
  name text not null unique,
  pin_hash text,
  pay_rate numeric(8,4) not null default 0.6500,
  active boolean not null default true,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists drivers_name_lower on drivers (lower(name));

create table if not exists trucks (
  id uuid primary key,
  number text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists trips (
  id uuid primary key,
  driver_id uuid not null references drivers (id),
  truck_id uuid not null references trucks (id),
  status text not null default 'open' check (status in ('open', 'closed')),
  start_date date not null,
  start_odometer integer not null check (start_odometer >= 0),
  start_photo_id uuid,
  end_date date,
  end_odometer integer check (end_odometer is null or end_odometer >= 0),
  end_photo_id uuid,
  notes text not null default '',
  pay_rate numeric(8,4) not null,
  tips numeric(10,2) not null default 0,
  paid_stop_count_override integer,
  stop_pay_override numeric(10,2),
  reimburse_override numeric(10,2),
  paid_on date,
  paid_via text check (paid_via is null or paid_via in ('ACH', 'Zelle')),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists trips_one_open_per_driver
  on trips (driver_id) where status = 'open';

create index if not exists trips_start_date on trips (start_date desc);

create table if not exists stops (
  id uuid primary key,
  trip_id uuid not null references trips (id) on delete cascade,
  position integer not null,
  occurred_at timestamp not null,
  city text not null,
  state text not null,
  stop_type text not null check (stop_type in ('pickup', 'delivery')),
  created_at timestamptz not null default now()
);

create index if not exists stops_trip_position on stops (trip_id, position);

create table if not exists photos (
  id uuid primary key,
  trip_id uuid not null references trips (id) on delete cascade,
  kind text not null check (kind in ('start_odometer', 'end_odometer', 'receipt')),
  content_type text not null,
  bytes bytea not null,
  created_at timestamptz not null default now()
);

create index if not exists photos_trip on photos (trip_id);

create table if not exists receipts (
  id uuid primary key,
  trip_id uuid not null references trips (id) on delete cascade,
  category text not null check (category in ('tolls', 'lumpers', 'scales', 'truck_wash', 'fuel', 'motel', 'repairs', 'other')),
  amount numeric(10,2),
  photo_id uuid references photos (id),
  created_at timestamptz not null default now()
);

create index if not exists receipts_trip on receipts (trip_id);

create table if not exists sessions (
  id uuid primary key,
  token_hash text not null unique,
  role text not null check (role in ('driver', 'admin')),
  driver_id uuid references drivers (id),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (
    (role = 'admin' and driver_id is null)
    or (role = 'driver' and driver_id is not null)
  )
);

create index if not exists sessions_driver on sessions (driver_id);

create table if not exists admin_attempts (
  id integer primary key check (id = 1),
  failed_attempts integer not null default 0,
  locked_until timestamptz
);

insert into admin_attempts (id) values (1) on conflict (id) do nothing;
