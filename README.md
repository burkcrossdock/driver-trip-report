# Driver Trip Report

Mobile trip reports for Roadrunner USA drivers. A driver picks their name, enters a 4-digit PIN, and logs the trip: truck, odometer, stops, and receipt photos. Dan reviews closed trips in the office area, checks the pay, and can export them.

## Run it locally

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The office area is [http://localhost:3000/admin](http://localhost:3000/admin).

Locally the app uses a Postgres-compatible database in `.pglite/` (gitignored). The first launch loads the driver names and truck numbers. There are no PINs until you set them in the office.

Set these in the environment of the process before you start the server. Do not commit them.

- `ADMIN_PASSWORD` — office sign-in. There is no default. Until it is set, `/admin` explains that sign-in is not set up.
- `ADMIN_API_KEY` — bearer token for `GET /api/v1/closed-trips`. Use a long random string. Until it is set, that URL says the export is not set up.

`DATABASE_URL` is set by hosting when the app is published. Leave it unset locally.

## Office setup

1. Set `ADMIN_PASSWORD`, open `/admin`, and sign in.
2. Open Drivers. For each driver, enter a 4-digit PIN and save. The app stores a scrypt hash, never the PIN.
3. Tell the driver the PIN. Their phone stays signed in for 60 days.
4. Five wrong PINs lock that driver for 15 minutes. The same rule applies to the office password. Clear a driver lock from their card.

Trucks start as 506, 508, 512, 514, 518, 520, and 522. Add, rename, or turn one off under Trucks. A turned-off truck cannot be used for a new trip.

## Pay

Miles are ending odometer minus starting odometer. Mileage pay is miles times the rate saved on the trip (the driver's rate when the trip started, default $0.65).

Stop pay is $25 per paid stop. On the California side, the first pickup and the first delivery are free. On the Texas side, the first pickup and the first delivery are free. Those are counted separately, in stop order. Every other stop, including stops in any other state, is paid.

Example: CA has 1 pickup and 2 deliveries, TX has 2 pickups and 2 deliveries. That is 3 paid stops, $75.

On a closed trip Dan can override the paid-stop count, the stop-pay dollars, reimbursements, tips, and the rate. Mark it paid with a date and ACH or Zelle.

Reimbursements are the receipt amounts (tolls, lumpers, scales, truck wash, fuel, motel, repairs, other) unless overridden. Taxable income is mileage pay + stop pay + tips. Total pay adds reimbursements.

DAYS in the export is the calendar span from the start date through the end date. A trip that starts and ends the same day is 1 day. December 1 through December 3 is 3 days.

## Export

Closed trips download as CSV from the office Trips screen. Columns:

`TRIP START, TRIP END, DAYS, DRIVER, MILES START, MILES END, TOTAL MILES, PAY RATE, REIMBURSE, STOP PAY, PER MILE $, TIPS, TAXABLE INCOME, TOTAL PAY, PAID BY, PAID VIA`

`GET /api/v1/closed-trips` returns the same numbers as JSON for a sheet tool. Send `Authorization: Bearer <ADMIN_API_KEY>`. Optional query params: `from`, `to` (`YYYY-MM-DD`), `driver` (id or exact name), `truck` (id or number). Each trip includes a `sheet` object with those column names.

## Photos

Photos are resized in the browser, then stored in the database. The ending odometer photo is required to close a trip. The starting odometer photo is optional. Receipt photos can have an amount or not.

## Sample trip

`npm run seed:demo` inserts one fake closed trip so you can look at the pay screen. It only runs when `DATABASE_URL` is unset, and it will not run while `npm run dev` has the local database open. Stop the dev server first. The live database is not seeded with trips.

## Deploy

The app declares a Postgres database in `cursor-app.json`. Publishing creates the database and sets `DATABASE_URL` for the build and the running app. Migrations run at the end of `npm run build`.

After it is public, set `ADMIN_PASSWORD` and `ADMIN_API_KEY` in the app's secrets and publish again so the office and the sheet feed turn on. Drivers do not use that password. They sign in with the PIN you set.

The app has to be reachable without a Cursor account, because the drivers are not on the Cursor team. Choose public access when you publish.
