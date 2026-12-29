# Rey Cloud account setup

## Supabase project
- Project: `rey-cloud`
- Project ref: `vlycsfiqhhjvuahugwvk`
- Region: `ap-southeast-1` (Singapore)
- The client uses the Supabase publishable key. It is not a service-role key.
- Tables: `rey_conversations`, `rey_messages`, and `rey_memories`.
- Row Level Security is enabled. Users can access only their own rows, and a message must belong to one of that user's conversations.

## Enable Google sign-in
1. Open Google Cloud Console and create/select a project for Rey.
2. Configure Google Auth Platform consent screen / branding.
3. Create an OAuth Client ID of type **Web application**.
4. Add this exact Authorized redirect URI in Google Cloud:
   `https://vlycsfiqhhjvuahugwvk.supabase.co/auth/v1/callback`
5. In Supabase Dashboard for `rey-cloud`, open Authentication -> Sign In / Providers -> Google.
6. Enable Google and paste the Google Web Client ID and Client Secret there. Do not commit the client secret to GitHub or put it in the APK.
7. In Authentication -> URL Configuration, add this Redirect URL:
   `rey://auth/callback`

The app's Google login button cannot complete authentication until these dashboard settings are configured.

## Windows app
The Google OAuth and Supabase account module is present as scaffolding, and the Electron bridge now validates the Supabase HTTPS handoff domain. However, the current renderer still disables cloud login during local testing and does not load the account module. Therefore cloud memory sync is NOT active in this branch; Rey currently uses local `memory.json` only. Do not assume the Google login setup steps alone enable sync. Re-enable this only after the renderer login flow, secure session handling, RLS policies, and real account round-trip tests are completed. Existing local `memory.json` is preserved.

After pulling the latest repository changes, run:

```powershell
npm install
npm start
```

## Android / APK status
The current application is still an Electron desktop app. It is **not yet an Android APK**. Do not try to rename the Windows executable or package the Electron app directly as an APK.

The Android app needs a mobile runtime (Capacitor or native Android), an Android-specific microphone/audio implementation, and a platform bridge for the avatar, speech, Gemini requests, and secure login callback. The shared Supabase schema and account identity are ready to be reused by that Android client. The APK build and real-device test are a separate next implementation phase.
