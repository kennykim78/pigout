# CheckYak Backend — Koyeb → Cloud Run Migration Runbook

Zero-downtime migration. Koyeb **stays up** the entire time and remains the rollback
target until you explicitly decommission it in Section VI.

Locked decisions: `min-instances=0` (scale-to-zero), `concurrency=80`, `cpu=1`,
`memory=512Mi`, region `asia-northeast3`. sharp removal is DEFERRED to post-cutover.

All commands are copy-pasteable. Set these once per shell:

```bash
export PROJECT_ID="YOUR_GCP_PROJECT_ID"
export REGION="asia-northeast3"
export REPO="checkyak"
export SERVICE="checkyak-backend"
export IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO}/${SERVICE}:latest"
gcloud config set project "${PROJECT_ID}"
```

---

## I. GCP provisioning

### 1. Enable APIs

```bash
gcloud services enable \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com
```

### 2. Create the Artifact Registry repo (asia-northeast3)

```bash
gcloud artifacts repositories create "${REPO}" \
  --repository-format=docker \
  --location="${REGION}" \
  --description="CheckYak backend images"
```

### 3. Create Secret Manager secrets (one per C1 secret)

Run for each secret. You will be prompted to paste the value (no trailing newline):

```bash
for S in \
  GEMINI_API_KEY \
  GEMINI_API_KEY_BACKUP \
  SUPABASE_SERVICE_ROLE_KEY \
  SUPABASE_ANON_KEY \
  NAVER_CLIENT_ID \
  NAVER_CLIENT_SECRET \
  MFDS_API_KEY \
  OPENDATA_MEDICINE_IDENTIFICATION_KEY \
  RECIPE_DB_API_KEY \
  HIRA_API_KEY \
  HIRA_SERVICE_KEY \
  ADMIN_AUTH_KEY ; do
  printf 'Creating secret %s — paste value then Ctrl-D:\n' "$S"
  gcloud secrets create "$S" --replication-policy="automatic" --data-file=- || \
  gcloud secrets versions add "$S" --data-file=-
done
```

(Use `--data-file=-` and pipe from a file/`printf` in CI; never echo secrets into shell history.)

### 4. Identify the Cloud Run runtime service account

By default Cloud Run uses the Compute Engine default SA. Capture it:

```bash
export PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"
export RUNTIME_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
echo "Runtime SA: ${RUNTIME_SA}"
```

### 5. Grant the runtime SA secretAccessor on every secret

```bash
for S in \
  GEMINI_API_KEY GEMINI_API_KEY_BACKUP SUPABASE_SERVICE_ROLE_KEY SUPABASE_ANON_KEY \
  NAVER_CLIENT_ID NAVER_CLIENT_SECRET MFDS_API_KEY OPENDATA_MEDICINE_IDENTIFICATION_KEY \
  RECIPE_DB_API_KEY HIRA_API_KEY HIRA_SERVICE_KEY ADMIN_AUTH_KEY ; do
  gcloud secrets add-iam-policy-binding "$S" \
    --member="serviceAccount:${RUNTIME_SA}" \
    --role="roles/secretmanager.secretAccessor"
done
```

### 6. (Public service) grant unauthenticated invoke

The frontend calls the API directly from browsers / the Android app, so the service
is public. Either set this now or add `--allow-unauthenticated` at deploy time:

```bash
gcloud run services add-iam-policy-binding "${SERVICE}" \
  --region="${REGION}" \
  --member="allUsers" \
  --role="roles/run.invoker"
```

---

## II. Build, push & deploy

### 1. Configure Docker auth for Artifact Registry

```bash
gcloud auth configure-docker "${REGION}-docker.pkg.dev"
```

### 2. Build the Cloud Run image (context = backend/)

Run from the repo root. Note the Dockerfile path and the `./backend` context:

```bash
docker build -f backend/Dockerfile.cloudrun -t "${IMAGE}" ./backend
docker push "${IMAGE}"
```

Alternative (no local Docker) — build in the cloud:

```bash
gcloud builds submit ./backend \
  --tag "${IMAGE}" \
  --region="${REGION}"
# (gcloud builds submit reads ./backend/Dockerfile by default; pass
#  --config with a cloudbuild step if you must target Dockerfile.cloudrun.)
```

### 3a. Deploy via the declarative Service spec (preferred)

Edit `backend/service.yaml` first: substitute the `image:` placeholder with `${IMAGE}`
and fill the Config `env` values (FRONTEND_URL, SUPABASE_URL, optional base URLs).

```bash
gcloud run services replace backend/service.yaml --region="${REGION}"
```

### 3b. Alternative — one-liner imperative deploy

Equivalent to the spec; secrets are referenced by name, no values in the command:

```bash
gcloud run deploy "${SERVICE}" \
  --region="${REGION}" \
  --image="${IMAGE}" \
  --platform=managed \
  --allow-unauthenticated \
  --min-instances=0 \
  --max-instances=10 \
  --concurrency=80 \
  --cpu=1 \
  --memory=512Mi \
  --port=8080 \
  --set-env-vars="NODE_ENV=production,FRONTEND_URL=https://YOUR_APP.vercel.app,SUPABASE_URL=https://YOUR_PROJECT.supabase.co" \
  --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest,GEMINI_API_KEY_BACKUP=GEMINI_API_KEY_BACKUP:latest,SUPABASE_SERVICE_ROLE_KEY=SUPABASE_SERVICE_ROLE_KEY:latest,SUPABASE_ANON_KEY=SUPABASE_ANON_KEY:latest,NAVER_CLIENT_ID=NAVER_CLIENT_ID:latest,NAVER_CLIENT_SECRET=NAVER_CLIENT_SECRET:latest,MFDS_API_KEY=MFDS_API_KEY:latest,OPENDATA_MEDICINE_IDENTIFICATION_KEY=OPENDATA_MEDICINE_IDENTIFICATION_KEY:latest,RECIPE_DB_API_KEY=RECIPE_DB_API_KEY:latest,HIRA_API_KEY=HIRA_API_KEY:latest,HIRA_SERVICE_KEY=HIRA_SERVICE_KEY:latest,ADMIN_AUTH_KEY=ADMIN_AUTH_KEY:latest"
```

> Do NOT pass `--set-env-vars PORT=...` — PORT is reserved on Cloud Run and rejected.

### 4. Capture the service URL

```bash
export RUN_URL="$(gcloud run services describe "${SERVICE}" --region="${REGION}" --format='value(status.url)')"
echo "Cloud Run URL: ${RUN_URL}"
```

---

## III. VERIFY Cloud Run (BEFORE touching the frontend)

### 1. Health check

```bash
curl -s -w '\nHTTP %{http_code}\n' "${RUN_URL}/api/health"
# expect: {"status":"ok"}  HTTP 200
```

### 2. Smoke a real analyze endpoint

Hit a Gemini-backed route to confirm secrets + downstream wiring resolve (adjust the
path/body to a current analyze endpoint, e.g. food quick-analysis):

```bash
curl -s -w '\nHTTP %{http_code}\n' -X POST "${RUN_URL}/api/food/quick-analyze" \
  -H 'Content-Type: application/json' \
  -d '{"foodName":"라면"}'
# expect: 2xx with an analysis payload (not a 5xx / missing-key error)
```

### 3. CORS — Vercel origin allowed

```bash
curl -s -i -X OPTIONS "${RUN_URL}/api/health" \
  -H "Origin: https://your-app.vercel.app" \
  -H "Access-Control-Request-Method: GET" | grep -i "access-control-allow-origin"
# expect: access-control-allow-origin reflecting the vercel.app origin
```

### 4. CORS — Android / no-origin allowed

```bash
curl -s -w '\nHTTP %{http_code}\n' "${RUN_URL}/api/health"
# no Origin header (mobile app / curl) must still return 200 — main.ts allows no-origin
```

Do NOT proceed to cutover until all four checks pass.

---

## IV. Cutover (web repoints immediately; Koyeb stays up)

The frontend resolves the API base from `VITE_API_URL` (see `src/services/api.ts:9`);
if unset it falls back to the hardcoded Koyeb URL (`src/services/api.ts:28`).

1. In the Vercel project settings → Environment Variables, set:

   ```
   VITE_API_URL = https://<run-url>/api
   ```

   (Include the `/api` suffix — the app appends route paths to this base.)

2. Trigger a Vercel redeploy (env changes require a rebuild). The web app now talks
   to Cloud Run on the next deploy; **Koyeb stays running** as fallback.

3. **Android app:** the API URL is baked at build time, so the installed app keeps
   using its baked URL. To move Android to Cloud Run you must rebuild the native app
   (with `VITE_API_URL` set) and ship a Play Store release. Until that release rolls
   out, keep Koyeb up so existing installs keep working.

---

## V. Rollback

Web rollback is instant and config-only — no redeploy of the backend:

1. In Vercel, revert `VITE_API_URL` back to the Koyeb base:

   ```
   VITE_API_URL = https://crooked-rhianon-wemeet-7ada3c05.koyeb.app/api
   ```

   (or delete the var to fall back to the hardcoded Koyeb URL in `api.ts:28`).

2. Redeploy on Vercel. Traffic returns to Koyeb. Cloud Run can stay up for retry/debug.

---

## VI. Decommission Koyeb, THEN post-cutover cleanup

Only after Cloud Run is verified, the Vercel web cutover is stable, AND the Android
store release is live:

1. Decommission Koyeb (pause first, delete once confident):

   ```bash
   # via Koyeb CLI / dashboard — pause the service, monitor, then delete
   koyeb service pause <service-id>
   # ...soak...
   koyeb app delete <app-id>
   ```

2. Post-cutover cleanup (separate commits — these touch shared/live-build files that
   were intentionally left frozen during migration):
   - Remove `sharp` from `backend/package.json` (now unused in `src/`) and drop the
     sharp toolchain notes from `backend/Dockerfile.cloudrun`.
   - Reconcile the legacy `backend/Dockerfile` / root `Dockerfile` / `backend/Procfile`
     (repoint or delete now that Koyeb is gone); repoint the old HEALTHCHECK to
     `/api/health`.
   - Optionally fold `Dockerfile.cloudrun` into the canonical `backend/Dockerfile`.
   - Remove the hardcoded Koyeb fallback in `src/services/api.ts:28`.
