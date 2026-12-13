# Rideway for Next.js

Rideway brings the rider and captain apps into one Next.js App Router project. Better Auth handles email/password accounts and cookie sessions. Next.js route handlers serve booking, fares, ride status, and captain location, with MongoDB for storage.

## Project structure

The app and migration script use TypeScript. Run `npm run typecheck` to generate Next.js route types and check the project.

| Location | Responsibility |
| --- | --- |
| `app/(auth)` | Rider and captain sign-in and signup pages with a shared layout |
| `app/(rider)` and `app/(captain)` | Dashboards and active ride pages for each role |
| `app/api` | Next.js route handlers, including Better Auth at `/api/auth/[role]/[...all]` |
| `components` | UI components grouped by feature |
| `hooks` | Reusable React hooks, including captain location updates |
| `lib/client`, `lib/server`, and `lib/shared` | Browser API clients, server logic, and shared types and utilities |
| `proxy.ts` | Redirects protected page requests that lack the appropriate Better Auth session cookie |

Route groups keep the existing page URLs, such as `/login` and `/captain-home`. Protected pages and API handlers validate sessions on the server.

## Run locally

Use Node.js 20.19 or newer and a running MongoDB instance. Start from the repository root.

```sh
cd rideway-next
npm ci
cp .env.example .env.local
openssl rand -base64 32
```

Paste the generated value into `BETTER_AUTH_SECRET` in `.env.local`. Set `MONGODB_URI` to a connection string that includes the database name. The example uses a local database called `rideway`. Keep `BETTER_AUTH_URL` at `http://localhost:3000` for local development and set it to your public HTTPS origin in production.

```sh
npm run dev
```

Open [Rideway](http://localhost:3000). Create a rider account and a captain account. The two account types have separate sessions and can share the same email. Request the captain's vehicle type, accept the request on the captain dashboard, and enter the rider's six-digit pickup code to start the trip.

Use `npm run build` and `npm start` to run a production build.

## Maps and ride updates

With the maps keys blank, the app uses clearly labeled demo suggestions and estimates. The booking and ride lifecycle still use MongoDB. To enable real addresses and estimates, set `GOOGLE_MAPS_API` to a server key with Places API (New) and Routes API enabled. Set `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` to a browser key for Maps JavaScript API to show the map. Rebuild when changing the public key in production.

Dashboards check for changes every 2.5 seconds. Captains can share their browser location, which updates about every 10 seconds. When pickup coordinates and a recent captain location are available, offers are limited to captains within 2 km who have the requested vehicle type.

## Import an existing database

Import before opening the new app to users. Finish any active trips in the old app first and back up the source database. In `.env.local`, set `LEGACY_MONGODB_URI` to the legacy backend's MongoDB URI (called `DB_CONNECT` in the old backend). Both connection strings must include their database names.

```sh
npm run migrate:legacy -- --dry-run
npm run migrate:legacy -- --apply
```

The import copies rider and captain accounts, vehicle details, and ride history into Rideway collections. Existing passwords continue to work. Users sign in again to get a Better Auth session. Unfinished legacy rides are copied as cancelled because the old booking records do not store the selected vehicle type. The importer preserves IDs and can resume after interruption. Existing account conflicts stop the import so they can be resolved before retrying.
