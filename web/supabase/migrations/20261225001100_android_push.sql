/*
  Alert notifications in the Android app, through Firebase.

  An Android device is saved as 'fcm:' and its Firebase token, with no keys:
  those belong to browser notifications. Everything else stays the same.
*/
alter table public.push_devices
  drop constraint push_devices_endpoint_check,
  alter column p256dh drop not null,
  alter column auth drop not null,
  add constraint push_devices_endpoint_check check (case
    when endpoint like 'fcm:%' then endpoint ~ '^fcm:[A-Za-z0-9_:.-]+$' and char_length(endpoint) between 24 and 1000 and p256dh is null and auth is null
    -- The server posts to these addresses, so only real push services are allowed.
    else endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'
      and char_length(endpoint) <= 1000 and p256dh is not null and auth is not null
  end);
