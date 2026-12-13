# SEATRON — Public Web App & Installable PWA

SEATRON is a full-stack AI assistant, voice command hub, and **MULTIPLEX** 3D animated video studio built with zero external Python dependencies.

## 1. Install as an App (Desktop & Mobile PWA)
Once deployed over HTTPS (or opened on `http://127.0.0.1:8765` locally):
- **Windows / macOS (Chrome or Edge):** Click the **Install SEATRON** icon in the browser address bar (or the **📲** button in the bottom-left sidebar).
- **Android (Chrome):** Open the menu (`⋮`) → **Install app** / **Add to Home screen**.
- **iPhone / iPad (Safari):** Tap **Share** → **Add to Home Screen**.

## 2. Publish as a Public Website for Everyone

### Option A: Render.com (Free Tier, Easiest)
1. Push this folder to a GitHub repository (`.gitignore` automatically excludes `.nova_config.json` so your personal API keys are never uploaded).
2. Go to [Render](https://render.com) → **New +** → **Blueprint** (or **Web Service**) and connect your GitHub repo.
3. Render automatically reads `render.yaml` / `Procfile` (`python -u server.py`) and gives you a public HTTPS URL (`https://seatron-ai.onrender.com`) that anyone in the world can open and install as an app.

### Option B: Docker / Railway / Fly.io / Google Cloud Run
```bash
docker build -t seatron-ai .
docker run -p 8765:8765 seatron-ai
```

## 3. Public Multi-User Security
- Public visitors can use **Basic Lookup Mode** (live Wikipedia + Google News) and **MULTIPLEX 3D Videos** immediately, or paste their own **Gemini / Groq / OpenAI / ElevenLabs** keys in **API Keys & Settings** (stored only in each visitor's browser `localStorage`).
- Your local `.nova_config.json` keys are only used on direct `127.0.0.1` localhost requests—never exposed to public visitors.
- If you want to sponsor shared AI/voice usage for all visitors on your public site, set `NOVA_PUBLIC_USE_ENV_KEYS=1` plus `GEMINI_API_KEY` / `ELEVENLABS_API_KEY` in your hosting provider's Environment Variables.
