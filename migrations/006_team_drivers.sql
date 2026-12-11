alter table trips add column if not exists is_team boolean not null default false;
alter table trips add column if not exists co_driver_id uuid references drivers (id);
alter table trips add column if not exists team_pay_mode text;
alter table trips add column if not exists team_pay_recipient_id uuid references drivers (id);

alter table trips drop constraint if exists trips_team_pay_mode_check;
alter table trips add constraint trips_team_pay_mode_check
  check (team_pay_mode is null or team_pay_mode in ('split', 'single'));

create unique index if not exists trips_one_open_per_codriver
  on trips (co_driver_id)
  where status = 'open' and co_driver_id is not null;

alter table adjustments add column if not exists driver_id uuid references drivers (id);
