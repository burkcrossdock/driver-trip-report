create table if not exists login_attempts (
  id uuid primary key,
  kind text not null check (kind in ('phone', 'ip')),
  subject text not null,
  failed_attempts integer not null default 0,
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  unique (kind, subject)
);

create index if not exists login_attempts_locked on login_attempts (kind, locked_until);
