-- Starting roster for Roadrunner USA. Names and truck numbers only.
-- PINs are never stored here. Dan sets each PIN in the office screen.
insert into drivers (id, name) values
  ('6be08d8a-3ccb-4d12-a5d5-d81544b94699', 'Bosh'),
  ('fe488d13-d3f2-427b-81ed-23b6d9f17677', 'Darrel Williams'),
  ('fcaae4c3-0867-45cf-a789-5f2d39aefeed', 'Tony Siryc'),
  ('36728a61-9de2-43db-b6c0-e3931b0d6119', 'Vladimir Melnichuk'),
  ('60c83506-3a3b-4eda-8acc-889ed70bec61', 'Ivan Orlev'),
  ('082dfb4a-b0e8-4c5a-af98-0ad9b76826f1', 'Body Tadese'),
  ('3f27aa3b-a423-4b3a-b6d0-2cfef70870a1', 'Greg Orlev'),
  ('d0f5f2b6-3b24-4c91-9b5f-74fd8e53f048', 'Begashaw Bogale'),
  ('b8e3723e-4a51-4cc0-bd56-0d4f2047f0e6', 'James Vorontsov'),
  ('78815e99-db76-4550-abe2-68d71de1b06d', 'Iurii Gnyra'),
  ('45f986f2-5c04-4f7f-b555-0fdd4f4ce71f', 'Mohamed Abdurahman'),
  ('c1588b1e-f1f1-4342-b927-46f9a7fd95b4', 'Yuriy Bogaychuk'),
  ('897e0c29-b953-4b2c-9dec-aed168475b9b', 'Laszlo Hegedus'),
  ('47c9b840-871d-4ecb-ad5d-8b1888829c2e', 'Aleks Muradyan'),
  ('ef150ff9-e9c3-40fd-89d8-e402641feec5', 'Sigay Belete'),
  ('7b0f9cb5-896f-4ef3-89d2-2c44d6a493ae', 'Ethan Randle'),
  ('a96f4437-49ce-4fcc-901e-704cfdc446a6', 'Ruvim Kozhushko'),
  ('af649043-3e6f-41e3-9633-1bcbd8f85762', 'Jordan Aweis'),
  ('0da32e5f-f476-473e-8f38-30cc229f45ba', 'Pablo Pintado'),
  ('7dc45898-5971-4f19-8f6b-fa8d167ff55b', 'Juan Ochoa Ramirez'),
  ('93918483-fd1b-4a9a-9590-0efcf23fe487', 'Volodymyr Kokhanets'),
  ('1b2397a6-b971-4934-b04c-fa4f962bb9f1', 'Ismael Ortiz')
on conflict (name) do nothing;

insert into trucks (id, number) values
  ('6e37cab1-a2c5-407a-b7bf-065f217f20b3', '506'),
  ('37c19750-bf6f-454c-8051-3287148a9ce6', '508'),
  ('5eec5860-33e8-4be7-897b-86bbf1d891ff', '512'),
  ('399d24b8-1ffe-4666-98a7-5ef54a9c1167', '514'),
  ('65f72ec6-3af9-490d-921b-3fa2fce0ae4b', '518'),
  ('3ad02b31-4630-4149-90ba-ba1114f39a34', '520'),
  ('26043baa-366e-4b46-b23d-0a09853fd096', '522')
on conflict (number) do nothing;
