#!/usr/bin/env bash
# 누락 시크릿 추가 — Koyeb에만 있고 로컬 .env엔 없던 값들을 Cloud Run에 무중단 추가.
# 기존에 등록된 7개 시크릿은 건드리지 않음(--update-secrets는 누적/덮어쓰기, 제거 아님).
# 실행: Git Bash에서  bash backend/scripts/cloudrun-add-secrets.sh
# 값은 화면에 출력되지 않음(read -s). 값 없으면 Enter로 건너뜀.
set -uo pipefail

PROJECT_ID="gen-lang-client-0289964318"
PROJECT_NUMBER="173870564000"
REGION="asia-northeast3"
SERVICE="checkyak-backend"
RUNTIME_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

gcloud config set project "${PROJECT_ID}" >/dev/null

# Koyeb에서 값 복사해 입력. 모르면 Enter로 건너뜀.
MISSING=(OPENDATA_MEDICINE_IDENTIFICATION_KEY HIRA_API_KEY HIRA_SERVICE_KEY ADMIN_AUTH_KEY GEMINI_API_KEY_BACKUP)

UPDATE=""
for S in "${MISSING[@]}"; do
  read -rsp "[$S] 값(없으면 Enter): " V; echo
  [ -z "$V" ] && { echo "  → 건너뜀"; continue; }
  if gcloud secrets describe "$S" >/dev/null 2>&1; then
    printf '%s' "$V" | gcloud secrets versions add "$S" --data-file=- >/dev/null
  else
    printf '%s' "$V" | gcloud secrets create "$S" --replication-policy="automatic" --data-file=- >/dev/null
  fi
  gcloud secrets add-iam-policy-binding "$S" \
    --member="serviceAccount:${RUNTIME_SA}" \
    --role="roles/secretmanager.secretAccessor" >/dev/null
  UPDATE="${UPDATE:+$UPDATE,}${S}=${S}:latest"
  echo "  → 등록"
done
V=""

if [ -z "$UPDATE" ]; then echo "추가할 시크릿 없음."; exit 0; fi

echo "=== Cloud Run에 시크릿 추가(무중단 새 리비전) ==="
gcloud run services update "${SERVICE}" --region="${REGION}" --update-secrets="${UPDATE}"
echo "완료. ADMIN_AUTH_KEY를 넣었다면 Cloud Run 어드민도 정상 동작합니다."
