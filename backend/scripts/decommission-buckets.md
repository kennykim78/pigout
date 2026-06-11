# Supabase Storage 버킷 폐기(Decommission) 런북

대상 버킷: **`food-images`**, **`daily_images`**

## 목적

디바이스 로컬 이미지 저장 전환(no-store) 코드가 배포된 이후, 더 이상 쓰이지 않는
Supabase Storage 버킷 `food-images`(음식 분석 사용자 이미지)와 `daily_images`(추천/일일
이미지 압축본)를 **수동으로** 비우고 삭제한다.

전환 이후 백엔드는 어떤 경로에서도 이 버킷에 업로드하지 않으며, 음식 이미지는
디바이스 로컬 + 대표 이미지(representative thumbnail) 다이렉트 URL로 렌더링된다.

---

## ⚠️ **경고 — 파괴적이며 되돌릴 수 없는 작업** ⚠️

> **버킷 삭제(EMPTY + DELETE)는 파괴적(DESTRUCTIVE)이며 되돌릴 수 없다(IRREVERSIBLE).**
> 삭제된 객체와 버킷은 복구할 수 없다.
> 이 작업은 **반드시 사람이 직접(manual), 명시적으로 확인(human-confirmed)한 뒤** 수행해야 한다.
> **빌드/배포 파이프라인에 절대 연결하지 말 것. 자동 실행 금지.**

---

## 사전 조건 체크리스트 (PRECONDITIONS)

아래 항목이 **모두 true**가 되기 전까지 버킷을 삭제하지 않는다.

- [ ] **D2 머지 + 백엔드 배포 완료** — 데드 메서드(`uploadImage` / `findExistingFoodImage` /
      `processAndUploadImage`)가 코드베이스에서 제거되었고, 해당 변경이 Koyeb에 배포되었다.
- [ ] **프런트엔드 배포 완료(Vercel + Android)** — 대표 이미지(representative thumbnail)
      폴백을 포함한 프런트엔드가 Vercel(웹)과 Android 앱 양쪽에 배포되었다.
- [ ] **온디바이스 E3 검증 완료** — 실기기에서 다음 4개 경로가 모두 정상:
  - 신규 촬영 사진이 즉시 표시된다.
  - 히스토리 재진입 시 대표 이미지(representative)로 표시된다.
  - 깨진/만료 URL 진입 시 `onError` → 대표 이미지로 자동 대체된다.
- [ ] **(선택) D4 마이그레이션 실행** — `migrations/20260611_null_legacy_image_urls.sql`로
      stale `image_url`을 NULL 처리하여 깨진 이미지 깜빡임을 사전 제거했다.
      (onError 폴백이 이미 처리하므로 필수는 아님.)
- [ ] **프로덕션 폴백 최종 확인** — 배포된 프로덕션 환경에서 폴백 경로가 실제로 동작함을 확인했다.

위 항목 중 하나라도 미충족이면 **중단**한다.

---

## 삭제 절차

각 버킷(`food-images`, `daily_images`)에 대해 **EMPTY(비우기) → DELETE(삭제)** 순서로 진행한다.
삭제 전 반드시 비워야 하며, 두 방법(대시보드 / CLI·SQL) 중 하나를 사용한다.

### 방법 A — Supabase 대시보드 (Storage UI)

1. Supabase 프로젝트 → 좌측 **Storage** 메뉴 진입.
2. 버킷 목록에서 **`food-images`** 선택.
3. 객체 전체 선택 → **Delete** 로 모든 객체를 비운다(EMPTY).
4. 버킷이 빈 것을 확인한 뒤, 버킷 우측 메뉴(또는 Bucket settings) → **Delete bucket**.
5. 확인 다이얼로그에서 버킷 이름을 입력하여 삭제를 확정한다(DELETE).
6. **`daily_images`** 버킷에 대해 3~5단계를 반복한다.

### 방법 B — CLI / SQL 대안

> 실행 전 `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`가 올바른 프로젝트를 가리키는지 확인할 것.

SQL(Storage 메타데이터 직접 조작 — SQL Editor에서 실행):

```sql
-- 1) 버킷 비우기(EMPTY): 객체 메타데이터 삭제
delete from storage.objects where bucket_id = 'food-images';
delete from storage.objects where bucket_id = 'daily_images';

-- 2) 버킷 삭제(DELETE)
delete from storage.buckets where id = 'food-images';
delete from storage.buckets where id = 'daily_images';
```

CLI 대안(서비스 롤 키 사용, 예시):

```bash
# 객체 목록/삭제는 storage API 또는 supabase-js 스크립트로 수행한다.
# 본 저장소의 선택적 헬퍼(dry-run 기본)를 사용할 수 있다:
npx ts-node backend/scripts/decommission-buckets.ts food-images daily_images           # dry-run (아무것도 삭제 안 함)
npx ts-node backend/scripts/decommission-buckets.ts food-images daily_images --confirm  # 실제 삭제 (사람이 직접)
```

---

## 금지 사항

- 이 작업을 **빌드/배포(build/deploy) 파이프라인에 연결하지 않는다.**
- 어떤 코드 경로도 버킷을 **자동 삭제하지 않는다.**
- `decommission-buckets.ts` 헬퍼는 `--confirm` 플래그 없이는 **어떤 삭제도 수행하지 않는다**(dry-run 기본).
- 위 사전 조건 체크리스트가 모두 충족되기 전에는 삭제하지 않는다.
