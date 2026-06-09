# F2 — 타임아웃 표준화 구현 보고 (Frontend)

대상: `src/services/api.ts` 만 수정. 컴포넌트/스토어/배포 config 미수정.

## 사전 확인

두 스트림 함수는 axios 인스턴스(`apiClient`)를 쓰지 않고 `fetch` + `ReadableStream` + `AbortController`를 사용함을 확인:

- `analyzeFoodByTextStream` — `fetch(.../food/text-analyze-stream)`, `signal: abortController.signal`
- `analyzeAllMedicinesStream` — `fetch(.../medicine/analyze-all-stream)`, `signal: abortController.signal`

따라서 F2-a의 30초 axios 통타임아웃은 스트림에 영향 없음(스트림은 별도로 inactivity 타임아웃 적용).

## F2-a — axios 기본 타임아웃 (30초)

`apiClient = axios.create(...)` 생성부에 `timeout: 30000` 추가.

- 위치: `src/services/api.ts` axios 인스턴스 생성부 (`baseURL` 다음 줄). 헬퍼 추가로 줄번호가 밀려 현재 약 84줄 부근.
- 효과: 일반 REST 호출들이 무한 대기하지 않음.

```ts
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000, // 일반 REST 호출 무한 대기 방지 (30초). SSE 스트림은 이 인스턴스를 쓰지 않음.
  headers: {
    "Content-Type": "application/json",
  },
});
```

## F2-b — 스트림 무이벤트(stall) 타임아웃 (45초)

`src/services/api.ts` 내부에 헬퍼 추가 (`API_BASE_URL` 정의 직후):

- `STREAM_STALL_TIMEOUT_MS = 45000` — 45초 동안 어떤 SSE 이벤트(start/stage/partial/result/error/complete)도 안 오면 stall로 간주.
- `createStreamStallTimer(onStall, label)` → `{ bump, clear }`
  - `bump()`: 이벤트 수신 시마다 호출, 타이머 리셋(연장). 이미 stall 발생 시 재시작 안 함.
  - `clear()`: 정상 result/complete/error/done/catch 시 호출, 누수 방지.
  - 만료 시 `onStall()` 1회 호출.
- `STREAM_STALL_MESSAGE = "응답이 지연되어 중단되었습니다. 다시 시도해주세요."`

이 통타임아웃이 아니라 "마지막 이벤트 이후 경과 시간" 기반이므로, 분석이 45초보다 오래 걸려도 이벤트가 꾸준히 오면 중단되지 않음.

### 두 스트림 함수 공통 적용 패턴

1. `abortController` 생성 직후 stall 타이머 생성:
   ```ts
   let stallNotified = false;
   const stallTimer = createStreamStallTimer(() => {
     stallNotified = true;
     abortController.abort();
     callbacks.onError?.({ message: STREAM_STALL_MESSAGE });
   }, "<label>");
   ```
2. `.then(response => {...})` 진입 시 `stallTimer.bump()` (스트림 시작 = 타이머 가동).
3. `processEvent()` 안에서 이벤트 파싱 직후 `stallTimer.bump()` (모든 이벤트 수신 시 연장).
4. 종료 이벤트(`result`/`error`/`complete`)에서 `stallTimer.clear()` 후 기존 콜백 호출.
5. 스트림 `done` 분기에서 `stallTimer.clear()`.
6. `.catch()`에서 `stallTimer.clear()`; `error.name !== "AbortError" && !stallNotified`일 때만 `onError` 통지(중복 방지).

stall 발생 시 `abortController.abort()` → `.catch`가 `AbortError`를 받아 무시 + `stallNotified` 플래그로 이중 통지 차단. 사용자에게는 stall onStall 콜백의 `onError({ message })`만 1회 전달됨.

### 기존 콜백/재시도 UI 호환

`StreamingCallbacks` 시그니처(onStart/onStage/onPartial/onResult/onError/onComplete) 변경 없음. stall은 기존 `onError`로 메시지만 흘려보내므로, `Result2.jsx:438-450` 및 `MedicineAnalysis.jsx:439-453`의 streamError 재시도 UI가 수정 없이 그대로 동작. 함수 export 시그니처(`(args, callbacks) => { abort }`) 불변 — 호출부 안 깨짐.

## stall 타임아웃 값 / 동작 요약

- 값: 45000ms (45초) 무이벤트.
- 동작: 45초 동안 SSE 이벤트가 하나도 없으면 `controller.abort()` + `onError({ message: "응답이 지연되어 중단되었습니다. 다시 시도해주세요." })`. 정상/에러 종료 시 타이머 clear.
- axios REST: 30000ms (30초) 통타임아웃 (스트림 제외).

## npm run build (verbatim, 발췌)

```
> pigout@0.0.0 build
> vite build

vite v5.4.21 building for production...
transforming...
✓ 577 modules transformed.
rendering chunks...
(!) C:/kenny_work/260224_pigout_ko/src/layout/SharedLayout.jsx is dynamically imported by ... App.jsx but also statically imported ... dynamic import will not move module into another chunk.
computing gzip size...
dist/index.html                                 1.51 kB │ gzip:  0.66 kB
...
dist/assets/Result2-BIEd3XR3.js                18.37 kB │ gzip:  5.65 kB
dist/assets/MedicineAnalysis-Cl2RNWeX.js       17.14 kB │ gzip:  5.42 kB
dist/assets/index-CJO0xNJq.js                  62.01 kB │ gzip: 16.69 kB
dist/assets/vendor-canvas-CBrSDip1.js         201.42 kB │ gzip: 48.03 kB
✓ built in 18.66s
```

결과: **성공 (exit 0)**. 유일한 경고는 변경과 무관한 기존 `SharedLayout.jsx` dynamic/static import 경고.
참고: 이 프로젝트의 `npm run build`는 vite 단독(별도 tsc 스텝 없음). 577개 모듈(TS `api.ts` 포함) 변환 에러 없음.
