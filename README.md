# Driver Trip Report

Mobile trip reports for Roadrunner USA drivers. A driver picks their name, enters a 4-digit PIN, and logs the trip: truck, odometer, stops, and receipt photos. The office reviews closed trips, checks the pay, and can export them.

## Run it locally

Node.js 22.

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The office area is [http://localhost:3000/admin](http://localhost:3000/admin).

With `DATABASE_URL` unset, the dev server uses a Postgres-compatible database in `.pglite/` (gitignored). Tables are created on startup. The driver list and truck list start empty. Add them in the office after you set `ADMIN_PASSWORD`.

```bash
ADMIN_PASSWORD='choose-one' ADMIN_API_KEY='a-long-random-string' npm run dev
```

Do not commit those values.

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | On Render | Postgres connection string. Render sets this from the database in `render.yaml`. Leave it unset for local dev. |
| `ADMIN_PASSWORD` | For the office | Password for `/admin`. There is no default. Until it is set, the office page says sign-in is not set up. |
| `ADMIN_API_KEY` | For the sheet feed | Bearer token for `GET /api/v1/closed-trips`. Use a long random string. Until it is set, that URL says the export is not set up. |
| `NODE_VERSION` | On Render | Set to `22` so the service uses Node 22. `package.json` also asks for `22.x`. |
| `PORT` | Set by Render | The web process listens on `0.0.0.0:$PORT`. |

There is no session secret. A sign-in creates a random token, stores only its SHA-256 hash, and puts the token in an httpOnly cookie. Driver cookies last 60 days. The office cookie lasts 14 days.

`DATABASE_URL_UNPOOLED`, when set, is used for migrations so an advisory lock is not left on a transaction pooler. Render's internal `connectionString` can be used directly.

## Office setup

1. Set `ADMIN_PASSWORD` and open `/admin`.
2. Open Drivers and add each driver: name, pay rate (default $0.65), and a 4-digit PIN. The app stores a scrypt hash, never the PIN. A driver with no PIN cannot sign in.
3. Open Trucks and add the truck numbers.
4. Tell each driver their PIN. The phone stays signed in for 60 days.
5. Five wrong PINs lock that driver for 15 minutes. The office password uses the same rule. Clear a driver lock from their card.

## Pay

Miles are ending odometer minus starting odometer. Mileage pay is miles times the rate saved on the trip (the driver's rate when the trip started, default $0.65).

Stop pay is $25 per paid stop. On the California side, the first pickup and the first delivery are free. On the Texas side, the first pickup and the first delivery are free. Those are counted separately, in stop order. Every other stop, including stops in any other state, is paid.

Example: CA has 1 pickup and 2 deliveries, TX has 2 pickups and 2 deliveries. That is 3 paid stops, $75.

On a closed trip the office can override the paid-stop count, the stop-pay dollars, reimbursements, tips, and the rate. Mark it paid with a date and ACH or Zelle.

Reimbursements are the receipt amounts (tolls, lumpers, scales, truck wash, fuel, motel, repairs, other) unless overridden. Taxable income is mileage pay + stop pay + tips. Total pay adds reimbursements.

DAYS in the export is the calendar span from the start date through the end date. A trip that starts and ends the same day is 1 day. December 1 through December 3 is 3 days.

## Export

Closed trips download as CSV from the office Trips screen. Columns:

`TRIP START, TRIP END, DAYS, DRIVER, MILES START, MILES END, TOTAL MILES, PAY RATE, REIMBURSE, STOP PAY, PER MILE $, TIPS, TAXABLE INCOME, TOTAL PAY, PAID BY, PAID VIA`

`GET /api/v1/closed-trips` returns the same numbers as JSON. Send `Authorization: Bearer <ADMIN_API_KEY>`. Optional query params: `from`, `to` (`YYYY-MM-DD`), `driver` (id or exact name), `truck` (id or number). Each trip includes a `sheet` object with those column names.

## Photos

The browser resizes each photo to a JPEG before upload. The server rejects anything that is not a JPEG or is larger than about 550 KB. Photo bytes are stored in Postgres (`bytea`), not on disk. The ending odometer photo is required to close a trip. The starting odometer photo is optional. Receipt photos can have an amount or not.

## Deploy on Render

`render.yaml` describes a web service and a Postgres database. It does not contain passwords.

- **Build command:** `npm ci && npm run build` (`next build`)
- **Start command:** `npm start`, which runs `node scripts/migrate.mjs && next start -H 0.0.0.0 -p $PORT`

Migrations create the tables on startup when `DATABASE_URL` is set, and again on every boot. They are additive and safe to run more than once. Locally, with no `DATABASE_URL`, `npm run dev` creates the same tables in `.pglite/`.

Set `ADMIN_PASSWORD` and `ADMIN_API_KEY` in the Render Dashboard. Render fills in `DATABASE_URL` from the database. The service must be reachable without a Cursor account, because drivers sign in with a PIN.
