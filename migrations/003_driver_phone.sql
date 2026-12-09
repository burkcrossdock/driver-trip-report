alter table drivers add column if not exists phone text;

create unique index if not exists drivers_phone_active
  on drivers (phone)
  where active = true and phone is not null;
