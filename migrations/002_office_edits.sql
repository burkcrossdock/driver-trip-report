create table if not exists adjustments (
  id uuid primary key,
  trip_id uuid not null references trips (id) on delete cascade,
  description text not null,
  amount numeric(10,2) not null,
  created_at timestamptz not null default now()
);

create index if not exists adjustments_trip on adjustments (trip_id, created_at);

create table if not exists audit_log (
  id uuid primary key,
  trip_id uuid not null references trips (id) on delete cascade,
  actor text not null check (actor in ('admin', 'driver')),
  actor_label text not null,
  summary text not null,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_trip on audit_log (trip_id, created_at);
