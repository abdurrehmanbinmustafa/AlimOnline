# Alim Online ASP.NET Backend

This backend is built as an ASP.NET Core Web API for the Alim Online React Native application.

## Features

- User registration and login
- Request creation and management
- Appointment scheduling and completion
- Alim availability tracking
- Profile data retrieval and updates
- Persistent SQLite database storage for deployment-friendly local or cloud use

## Run locally

1. Install .NET SDK 8.0 or later.
2. Open a terminal in `backend/`.
3. Set the JWT signing secret (required, at least 32 random characters).
   The backend refuses to start without it. Never commit a real secret;
   `appsettings.json` intentionally ships with an empty `Jwt:Key`.

   PowerShell (Windows):

   ```powershell
   $env:Jwt__Key = "<random-32+-character-secret>"
   dotnet run
   ```

   bash:

   ```bash
   Jwt__Key="<random-32+-character-secret>" dotnet run
   ```

   Generate one with PowerShell:
   `[Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Maximum 256 }))`
   Keep the same secret across restarts, or all existing login tokens
   become invalid and users must log in again.

4. Run `dotnet restore` once, then `dotnet run` as above.

## Authentication

- `POST /api/auth/register` and `POST /api/auth/login` return a JWT access
  token (`token`, `tokenType: "Bearer"`, `expiresAt`, default 7 days —
  configurable via `Jwt:ExpiryMinutes`). Send it on every other request:
  `Authorization: Bearer <token>`.
- Public endpoints: `GET /api/auth/health`, register, login, and
  `GET /api/services` (service names only).
- Every other endpoint requires a valid token **and** ownership: a customer
  can only access their own profile/requests/appointments/favorites/
  teaching data, and an Alim only their own. Ids in the route/body must
  match the token claims (`sub`, `role`, `customerId`/`alimId`), otherwise
  the API returns `403`. Missing/expired tokens return `401`.
- Passwords are hashed with PBKDF2-HMAC-SHA256 (600k iterations, salted).
  Legacy unsalted SHA-256 hashes still verify and are automatically
  upgraded to PBKDF2 on the user's next successful login.

The API runs on `http://0.0.0.0:9999` for the current mobile app configuration.

## Database

The app stores and retrieves data in a local SQLite database file created inside the backend folder:

```text
backend/AlimOnline.db
```

The database is created automatically when the app starts with `EnsureCreated()`.

## Endpoints

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/profile/{id}`
- `GET /api/users/{id}`
- `PUT /api/users/{id}`
- `GET /api/requests`
- `GET /api/requests/alim/{alimId}`
- `POST /api/requests`
- `PUT /api/requests/{id}/status`
- `GET /api/appointments`
- `GET /api/appointments/alim/{alimId}`
- `POST /api/appointments`
- `PUT /api/appointments/{id}/complete`
- `GET /api/availability/alim/{alimId}`
- `GET /api/teaching/attendance/alim/{alimId}/student/{customerId}`
- `POST /api/availability`
- `PUT /api/availability/{id}`

## Notes

- Data is persisted in SQLite and is retrievable through the API.
- Passwords are hashed using PBKDF2-HMAC-SHA256 (see Authentication above).
- Swagger is enabled in development mode for easy API exploration.
- The mobile app uses a configurable API base URL. For a physical Android device, set `globalThis.__API_BASE_URL__` to the backend's reachable LAN address, such as `http://<computer-LAN-IP>:9999`.
