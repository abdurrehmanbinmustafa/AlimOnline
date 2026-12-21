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
3. Run:

```bash
dotnet restore
dotnet run
```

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
- Passwords are hashed using SHA-256.
- Swagger is enabled in development mode for easy API exploration.
- The mobile app uses a configurable API base URL. For a physical Android device, set `globalThis.__API_BASE_URL__` to the backend's reachable LAN address, such as `http://<computer-LAN-IP>:9999`.
