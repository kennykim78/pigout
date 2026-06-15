#!/usr/bin/env bash
# CheckYak 백엔드 Cloud Run 배포 — 시크릿 생성 → 배포 → 검증 원샷 스크립트.
#
# 사전조건(이미 완료됨): 프로젝트 설정, API 활성화, Artifact Registry 생성, 이미지 빌드/푸시.
# 실행: Git Bash에서  bash backend/scripts/cloudrun-deploy.sh
# 시크릿 값은 이 스크립트(로컬)에서만 입력되며 화면/히스토리에 남지 않습니다(read -s).
# Koyeb는 그대로 살아있음 — 이 단계는 Cloud Run만 띄움(컷오버는 별도, cloud-run-migration.md IV).
set -euo pipefail

PROJECT_ID="gen-lang-client-0289964318"
PROJECT_NUMBER="173870564000"
REGION="asia-northeast3"
SERVICE="checkyak-backend"
IMAGE="asia-northeast3-docker.pkg.dev/${PROJECT_ID}/checkyak/${SERVICE}:latest"
RUNTIME_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

gcloud config set project "${PROJECT_ID}"

echo "=== 설정값(plain env) ==="
DEFAULT_FRONTEND="https://pigout.vercel.app"
read -rp "FRONTEND_URL [${DEFAULT_FRONTEND}]: " FRONTEND_URL
FRONTEND_URL="${FRONTEND_URL:-$DEFAULT_FRONTEND}"
read -rp "SUPABASE_URL (예: https://xxxx.supabase.co): " SUPABASE_URL

# 선택 base-url 오버라이드는 비워두면 코드 기본값 사용 → env에 안 넣음.

echo
echo "=== 시크릿 입력 (값 없으면 Enter로 건너뜀 — 선택 시크릿은 비워도 됨) ==="
SECRETS=(
  GEMINI_API_KEY
  GEMINI_API_KEY_BACKUP
  SUPABASE_SERVICE_ROLE_KEY
  SUPABASE_ANON_KEY
  NAVER_CLIENT_ID
  NAVER_CLIENT_SECRET
  MFDS_API_KEY
  OPENDATA_MEDICINE_IDENTIFICATION_KEY
  RECIPE_DB_API_KEY
  HIRA_API_KEY
  HIRA_SERVICE_KEY
  ADMIN_AUTH_KEY
)
SET_SECRETS=""
for S in "${SECRETS[@]}"; do
  read -rsp "[$S] 값: " VAL; echo
  if [ -z "${VAL}" ]; then
    echo "  → 건너뜀 (이 시크릿은 배포에서 제외)"
    continue
  fi
  if gcloud secrets describe "$S" >/dev/null 2>&1; then
    printf '%s' "$VAL" | gcloud secrets versions add "$S" --data-file=- >/dev/null
    echo "  → 새 버전 추가"
  else
    printf '%s' "$VAL" | gcloud secrets create "$S" --replication-policy="automatic" --data-file=- >/dev/null
    echo "  → 생성"
  fi
  gcloud secrets add-iam-policy-binding "$S" \
    --member="serviceAccount:${RUNTIME_SA}" \
    --role="roles/secretmanager.secretAccessor" >/dev/null
  SET_SECRETS="${SET_SECRETS:+$SET_SECRETS,}${S}=${S}:latest"
done
unset VAL

if [ -z "${SET_SECRETS}" ]; then
  echo "ERROR: 등록된 시크릿이 없습니다. 최소 GEMINI_API_KEY / SUPABASE_SERVICE_ROLE_KEY는 필요합니다." >&2
  exit 1
fi

echo
echo "=== 배포 (scale-to-zero, 서울 리전) ==="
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
  --set-env-vars="NODE_ENV=production,FRONTEND_URL=${FRONTEND_URL},SUPABASE_URL=${SUPABASE_URL}" \
  --set-secrets="${SET_SECRETS}"

RUN_URL="$(gcloud run services describe "${SERVICE}" --region="${REGION}" --format='value(status.url)')"
echo
echo "=== Cloud Run URL: ${RUN_URL} ==="

echo "--- (1) 헬스체크 ---"
curl -s -w '\nHTTP %{http_code}\n' "${RUN_URL}/api/health"

echo "--- (2) Gemini 백엔드 스모크 (simple-text-analyze) ---"
curl -s -w '\nHTTP %{http_code}\n' -X POST "${RUN_URL}/api/food/simple-text-analyze" \
  -H 'Content-Type: application/json' \
  -H 'x-device-id: smoke-test' \
  -d '{"foodName":"라면","diseases":[]}'

echo "--- (3) CORS: Vercel origin 허용 확인 ---"
curl -s -i -X OPTIONS "${RUN_URL}/api/health" \
  -H "Origin: ${FRONTEND_URL}" \
  -H "Access-Control-Request-Method: GET" | grep -i "access-control-allow-origin" || echo "(allow-origin 헤더 없음 — main.ts CORS 확인 필요)"

echo
echo "완료. 위 3개 검증이 모두 정상이면 cloud-run-migration.md IV(컷오버: Vercel VITE_API_URL=${RUN_URL}/api 설정)로 진행."
echo "Koyeb는 롤백 대상이므로 그대로 유지하세요."
