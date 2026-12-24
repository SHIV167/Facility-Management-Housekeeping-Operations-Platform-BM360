# BM360 Facility Management - Android App

Native Android application for the BM360 Bharat Mandapam housekeeping and facility operations platform. Built with Expo + React Native + TypeScript.

## Features

- **Splash screen** — BM360 logo on dark teal background
- **Login** — Mobile OTP (`123456`), Admin/ITPO username-password
- **Role-based dashboards:**
  - **Agency Manager/Supervisor/Field Staff** — Complaints, Attendance, Profile
  - **ITPO Official** — Zone-scoped complaints, new complaint
  - **ITPO Administrator** — Officials directory
  - **Admin** — Full CRUD: complaints, agencies, staff, officials, zones, attendance, notifications
- **Zone-based filtering** — Each user sees only their assigned zones
- **Real-time sync** — Same PostgreSQL database as web app
- **Photo uploads** — Camera/library for complaint evidence and attendance
- **Notifications** — Zone-scoped alert system

## Tech Stack

- **Expo SDK 58** — React Native framework
- **Expo Router** — File-based navigation
- **TypeScript** — Type safety
- **expo-secure-store** — Encrypted token storage
- **expo-image-picker** — Camera and photo library
- **@expo/vector-icons** — Ionicons

## Setup

```bash
cd android-app
npm install
npx expo start
```

Scan the QR code with **Expo Go** on your Android device, or press `a` for emulator.

## API Configuration

The app connects to the production API by default:

```json
// app.json
"extra": {
  "apiBase": "https://facility-management-housekeeping-d404.onrender.com"
}
```

For local development, change `apiBase` to your local server URL.

## Authentication

- **Mobile users** — 10-digit mobile + OTP `123456`
- **Admin/ITPO** — Username + password (same as web)
- Token stored in `expo-secure-store`, sent as `Authorization: Bearer <token>`

## Database

Uses the same PostgreSQL database as the web app via the Next.js API. No direct database connection.

## Project Structure

```
android-app/
├── app.json              # Expo config, API base URL, app icon
├── package.json          # Dependencies
├── src/
│   ├── app/              # Expo Router routes
│   │   ├── _layout.tsx   # Root layout, auth provider
│   │   ├── index.tsx     # Splash/redirect
│   │   ├── login.tsx     # Login screen
│   │   └── dashboard.tsx # Role-based dashboard
│   ├── components/       # Shared UI components
│   │   ├── DashboardShell.tsx  # Header + bottom nav
│   │   ├── LoadingScreen.tsx   # Custom splash
│   │   └── ui.tsx               # Cards, buttons, modals
│   ├── lib/              # Utilities
│   │   ├── api.ts        # HTTP client with bearer token
│   │   ├── auth.tsx      # Auth context, session management
│   │   └── theme.ts      # Colors, spacing
│   └── screens/          # Dashboard screens
│       ├── LoginScreen.tsx
│       ├── AgencyDashboard.tsx
│       ├── OfficialDashboard.tsx
│       ├── ItpoDashboard.tsx
│       └── AdminDashboard.tsx
└── assets/               # Icons, logo, splash
```

## Development

```bash
# Type check
npx tsc --noEmit

# Lint
npx expo lint

# Export bundle for testing
npx expo export --platform android

# Build APK (requires EAS)
npx eas-cli build --platform android
```

## Environment

- **Node.js** 18+
- **Expo CLI** — `npx expo`
- **Expo Go** app on Android device

## Notes

- This app is part of the main BM360 repository but is a separate project
- All API calls go through the Next.js backend — no direct database access
- Photos are uploaded as multipart form-data and stored server-side
