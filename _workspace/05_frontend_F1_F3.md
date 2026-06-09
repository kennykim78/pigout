# Frontend F1 + F3 구현 보고

## 신규 파일

- `src/components/AppAlertModal.jsx` (신규 생성)
  - Props: `{ isOpen, message, title, onClose }`. `isOpen` false면 `null` 반환.
  - 풀스크린 오버레이 `fixed inset-0 z-[200] flex items-center justify-center p-6`, `bg-black/60 backdrop-blur-[2px]` 배경(클릭 시 onClose), `bg-surface-container-lowest rounded-[24px] shadow-2xl` 카드.
  - (선택)title `text-on-surface font-bold`, message `text-on-surface-variant whitespace-pre-line`, 단일 "확인" 버튼 `bg-secondary text-white ... rounded-xl`(autoFocus, onClick=onClose). MD3 토큰·Tailwind만 사용. 한국어 UI.

## F1 — alert() → setAlertMsg() 치환 건수

각 페이지: `const [alertMsg, setAlertMsg] = useState(null)` 추가, JSX 말미에 `<AppAlertModal isOpen={!!alertMsg} message={alertMsg} onClose={() => setAlertMsg(null)} />` 렌더, AppAlertModal import 추가. 기존 메시지 문구·제어흐름(return 등) 보존.

| 파일 | 치환 건수 |
|------|-----------|
| `src/pages/Main.jsx` | 9건 |
| `src/pages/Medicine.jsx` | 8건 |
| `src/pages/FoodConfirm.jsx` | 2건 |

### Main.jsx (9건)
- processImageFile: 유효한 음식 이미지 아님(`data.message || "유효한 음식 이미지가 아닙니다."`)
- startVoiceRecognition: 음성 인식 미지원 / 마이크 권한(설정 이동) / not-allowed 마이크 권한 (3건)
- handleAnalyzeClick: 음식 이름/사진 입력 안내
- startAnalysis: 분석 데이터 불완전 / ERR_NETWORK / 400 음식 아님 / 일반 분석 오류 (4건)

### Medicine.jsx (8건)
- handleDeleteMedicine: 삭제 실패 (참고: 같은 함수의 `confirm("이 약을 삭제하시겠습니까?")`는 Yes/No 필요 → 스코프 외, 그대로 둠)
- analyzeImageAndNavigate: 이미지 분석 실패(result.message) / 이미지 분석 중 오류 (2건)
- startVoiceRecognition: 음성 인식 미지원 / 마이크 권한(설정 이동) / not-allowed 마이크 권한 (3건)
- handleAnalyzeClick: 입력 안내 / 분석 오류 (2건)

### FoodConfirm.jsx (2건)
- handleAnalyze: 음식 이름 입력 안내 / 분석 실패

> 보고: Medicine.jsx 137행의 `window.confirm("이 약을 삭제하시겠습니까?")`는 Yes/No 분기가 필요하여 단순 메시지 모달로 치환하지 않고 그대로 유지함(이번 스코프는 단순 통지 alert만).

## F3 — quick 분석 in-flight 가드 (이중 호출 방지)

`const analyzingRef = useRef(false)` 추가(두 파일 모두 `useRef` 기존 import 존재). 진입 즉시 `if (analyzingRef.current) return; analyzingRef.current = true;`, `finally`에서 `analyzingRef.current = false;` 해제. 기존 `isLoading`(버튼 disable)은 유지.

### Main.jsx
- ref 선언: `src/pages/Main.jsx:29`
- `processImageFile` 진입 가드: `src/pages/Main.jsx:193`(가드), 해제 `finally`: `src/pages/Main.jsx:262`
- `startAnalysis` 진입 가드: `src/pages/Main.jsx:366`(가드), 해제 `finally`: `src/pages/Main.jsx:476` (캐시 히트 즉시 navigate 경로도 동일 진입점에서 가드됨; try 내 `return`도 finally 통해 해제)

### Medicine.jsx
- ref 선언: `src/pages/Medicine.jsx:72`
- `analyzeImageAndNavigate` 진입 가드: `src/pages/Medicine.jsx:209`(가드), 해제: 신규 `finally` 추가 `src/pages/Medicine.jsx:259`
- `handleAnalyzeClick` 텍스트 분석 경로 진입 가드: `src/pages/Medicine.jsx:362`(가드), 해제: 신규 `finally` 추가 `src/pages/Medicine.jsx:451` (이미지 경로는 `analyzeImageAndNavigate`로 위임되어 그쪽 가드 적용; 검증 실패 early-return은 가드 전이라 영향 없음)

> 라인 번호는 편집 후 기준 근사치. FoodConfirm.jsx는 quick 분석 트리거가 아니므로 F3 가드 미적용(스코프대로 alert 치환만).

## npm run build (verbatim 핵심)

```
> pigout@0.0.0 build
> vite build

vite v5.4.21 building for production...
transforming...
✓ 578 modules transformed.
rendering chunks...
(!) C:/kenny_work/260224_pigout_ko/src/layout/SharedLayout.jsx is dynamically imported by C:/kenny_work/260224_pigout_ko/src/App.jsx but also statically imported by C:/kenny_work/260224_pigout_ko/src/App.jsx, dynamic import will not move module into another chunk.
computing gzip size...
... (asset list) ...
✓ built in 38.48s
```

빌드 성공(exit 0). 유일한 경고는 기존 SharedLayout dynamic/static import 경고로 본 작업과 무관.

## 제약 준수
- 수정/생성 파일: `AppAlertModal.jsx`(신규), `Main.jsx`, `Medicine.jsx`, `FoodConfirm.jsx`만.
- 배포 config(vercel.json / capacitor.config.ts / Dockerfile 등) 미변경.
- export 시그니처/라우팅 미변경. 네이티브 동작 변경 없음 → cap sync 불필요.
