# ICX Studios Mobile (`@icx/mobile`)

Production Expo SDK 53 / React Native 0.79 / React 19 mobile client for **ICX Studios** (Customers & Photographers), engineered in 100% contract, design, and security parity with `@icx/web` and `@icx/server`.

---

## 1. Connecting Mobile to the Shared Backend (`apps/server`)

Both the Web platform and this Mobile platform connect to the **exact same ICX API server, PostgreSQL 16 database, and Redis 7 cluster**.

1. Copy `.env.example` to `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Set `EXPO_PUBLIC_API_URL` to your active shared backend:
   - **Shared Server on LAN (e.g. Web/Backend PC):** `http://<LAN-IP>:4000/api/v1` (ensure `CORS_ORIGINS` and port `4000` are reachable on your Wi-Fi network)
   - **Android Emulator on same PC:** `http://10.0.2.2:4000/api/v1`
   - **Production Cloud:** `https://api.icxstudios.com/api/v1`
3. **In-App Live Server Sync:** Tap **Server Sync** in the top-right corner of the Sign In screen (or inside **Account & Security**) to test `/api/v1/health` latency, verify PostgreSQL + Redis connectivity, and switch endpoints without rebuilding.

---

## 2. Two-Computer Git Synchronization Protocol

To guarantee zero merge conflicts while Computer #1 works on `apps/web` and Computer #2 works on `apps/mobile`:

```powershell
# 1. Pull latest shared contracts or server updates from main cleanly:
git fetch origin
git rebase origin/main

# 2. Verify full monorepo type safety & production bundles before pushing:
npm run typecheck
npm run build

# 3. Push mobile branch for clean PR / fast-forward merge:
git push -u origin feat/mobile-platform
```

---

## 3. Development & Production Builds

```powershell
# Start Expo Metro Bundler (Scan QR in Expo Go / Dev Client, or press a/i/w)
npm run dev --workspace=@icx/mobile

# Compile production Hermes/Metro bundles for both Android & iOS
npm run build --workspace=@icx/mobile

# Cloud / Store Production Builds via EAS (App Store .ipa & Play Store .aab)
npx eas-cli build --platform all --profile production
```
