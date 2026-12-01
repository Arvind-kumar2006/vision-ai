# Pehchaan Mobile

A React Native (Expo) app for the Pehchaan REST API, with four bottom tabs:

| Tab | What it does |
| --- | --- |
| **Caption** | Describes a photo with BLIP / CATR / SAT and shows a per-word attention heatmap. |
| **Prescription** | Reads medicine names, strengths and “what it’s for” from a prescription photo. |
| **Product label** | Reads allergens, nutrition and Nutri-Score from a food label, then fetches a plain-language explanation. |
| **Plants** | Identifies a plant from 1–5 photos using Pl@ntNet and shows medicinal uses in English, Hindi or Kannada. |

## Run it

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code with Expo Go, or press `i` / `a` for a simulator. The app uses the
deployed Hugging Face Space by default. To point it at another server, copy
`.env.example` to `.env` and set `EXPO_PUBLIC_API_BASE_URL`, then restart Expo with
`npx expo start --clear`.

For a local backend, use `http://localhost:8000/api` in a simulator or
`http://<your-computer-ip>:8000/api` on a physical device on the same Wi-Fi.

All four tools need internet access: analysis runs on the server. Photos are
JPEG-compressed and resized to at most 2000 px on the long side before upload.

## Checks

```bash
npx tsc --noEmit
npx expo lint
npx expo-doctor
```

## Notes

- Routes live in `src/app/` (Expo Router). Components, hooks, API client and
  helpers live under `src/` outside the routes.
- Light/dark theme follows the system setting; the moon/sun button in each
  screen header toggles it.
- The results are reading aids, not medical advice. Every screen carries a
  disclaimer and a short note about what data is sent to the server.
