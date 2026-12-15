# Security and privacy model

- Motion Forge binds its development and local production server to `127.0.0.1` by default.
- It does not have a sign-in system, cloud storage, telemetry, AI API, or analytics integration.
- A reference clip is selected through the current browser and processed with the local HTML video and canvas APIs.
- The PNG contact sheet and frame data remain in browser memory until explicitly exported.
- Saved editable projects go to an ignored local `projects/` directory. Rendered videos go to an ignored local `out/` directory.
- The Git repository contains only application code, schema documentation, and a fictional starter storyboard.
- The local HTTP API is intentionally unauthenticated and should stay on loopback. Do not bind it to a public interface or reverse-proxy it.
- Do not commit secrets, customer screenshots, unreleased campaigns, private audio, licensed footage, or generated review reports.

Local processing does not guarantee that a file is private from other software or users on the same device. If you send a prompt, video, or contact sheet to an AI provider, that is a separate data-sharing choice.
