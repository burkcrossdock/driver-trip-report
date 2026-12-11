alter table stops drop constraint if exists stops_stop_type_check;

alter table stops add constraint stops_stop_type_check
  check (stop_type in ('pickup', 'delivery', 'parking', 'repair_shop', 'home'));
