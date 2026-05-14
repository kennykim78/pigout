# Capacitor 마이그레이션 완료 가이드

## ✅ 완료된 작업

### 1. Capacitor 패키지 설치

- `@capacitor/core` - Capacitor 핵심 라이브러리
- `@capacitor/cli` - Capacitor CLI 도구
- `@capacitor/android` - Android 플랫폼
- `@capacitor/ios` - iOS 플랫폼 (나중에 사용 가능)
- `@capacitor-community/admob` - AdMob 플러그인

### 2. 프로젝트 구성

- ✅ `capacitor.config.ts` 생성
  - App ID: `com.kennykim78.pigoutapp`
  - App Name: `pigout-app`
  - Web Directory: `dist` (Vite 빌드 출력)
  - Android 설정: 혼합 콘텐츠 허용, 디버깅 활성화

### 3. 웹 앱 빌드

- ✅ Vite로 웹 앱 빌드 (`npm run build`)
- ✅ `dist/` 폴더 생성됨
- ✅ FoodQuickResult.jsx 수정 (구조 오류 수정)

### 4. Android 플랫폼 추가

- ✅ `npx cap add android` 실행
- ✅ Android 프로젝트 구조 생성
- ✅ 웹 assets 복사
- ✅ Gradle 동기화

### 5. AdMob 설정

- ✅ AdMob 플러그인 설치
- ✅ `AndroidManifest.xml`에 Google Ads 메타데이터 추가
  - AdMob App ID: `ca-app-pub-1584652684739090~3106856740`
- ✅ `MainActivity.java`에 MobileAds 초기화 코드 추가
- ✅ React Hook `useAdMob.js` 생성 (웹에서 AdMob 제어)

### 6. Capacitor 동기화

- ✅ `npx cap sync android` 완료
- ✅ AdMob 플러그인 확인됨

---

## 📋 다음 단계: Android Studio에서 빌드

### 전제 조건

1. **Android Studio** 설치됨
2. **Android SDK** 설치됨 (API Level 24 이상)
3. **Java JDK 11 이상** 설치됨

### 빌드 및 APK 생성 단계

#### Step 1: Android Studio에서 프로젝트 열기

```bash
# Windows의 경우
start android\
# 또는 Android Studio에서 수동으로 폴더 열기: c:\kenny_work\260224_pigout_ko\android
```

#### Step 2: 그래들 동기화 대기

- Android Studio가 자동으로 Gradle 빌드 시스템을 초기화합니다
- 완료될 때까지 대기 (초당 몇 분)

#### Step 3: 서명된 APK 생성

1. **Build** 메뉴 → **Build Bundle(s) / APK(s)** → **Build APK(s)**
2. 또는 **Build** → **Generate Signed Bundle/APK...**
   - Keystore 선택 (새로 생성하거나 기존 사용)
   - 모듈 선택: `app`
   - Release 빌드 타입 선택
   - ProGuard/R8 활성화 (선택사항)

#### Step 4: 빌드 완료

- APK는 `android/app/release/app-release.apk`에 생성됩니다

### 물리 기기에서 테스트

#### 1. USB 디버깅 활성화

```
Settings > Developer Options > USB Debugging (켜기)
```

#### 2. 기기 연결 및 인식 확인

```bash
adb devices
# 기기 ID가 표시되어야 함
```

#### 3. APK 설치

```bash
adb install android/app/release/app-release.apk
```

#### 4. 앱 실행 및 테스트

- 홈 화면에서 "pigout-app" 찾아 실행
- AdMob 테스트 광고 표시 확인
- 음식 분석, 약 분석 기능 테스트

---

## 🎯 WebView 구조

### 웹 <→ 네이티브 통신

웹 앱에서 네이티브 기능(AdMob, 카메라, 진동 등)을 호출할 수 있습니다:

```javascript
import { useAdMob } from "./hooks/useAdMob";

function MyComponent() {
  const { showRewardedInterstitialAd, isNative } = useAdMob();

  const handleWatchAd = async () => {
    if (isNative) {
      const adShown = await showRewardedInterstitialAd();
      if (adShown) {
        console.log("사용자가 광고를 봤습니다!");
      }
    }
  };

  return <button onClick={handleWatchAd}>광고 보고 결과 공유</button>;
}
```

---

## 📱 앱 아키텍처

```
pigout-app (React/Vite 웹)
    ↓
Capacitor WebView (네이티브 컨테이너)
    ↓
┌─────────────────┬──────────────┐
│  Android Native │  iOS Native  │
│  (Java/Kotlin)  │ (Swift/Obj-C)│
├─────────────────┼──────────────┤
│  • AdMob        │  • AdMob     │
│  • Camera       │  • Camera    │
│  • Vibration    │  • Vibration │
│  • Storage      │  • Storage   │
└─────────────────┴──────────────┘
```

---

## 🔧 주요 파일 위치

| 파일                | 위치                                  | 역할                           |
| ------------------- | ------------------------------------- | ------------------------------ |
| capacitor.config.ts | 프로젝트 루트                         | Capacitor 설정                 |
| build.gradle        | `android/app/`                        | Android 빌드 설정              |
| AndroidManifest.xml | `android/app/src/main/`               | Android 앱 manifest            |
| MainActivity.java   | `android/app/src/main/java/...`       | 메인 Android 액티비티          |
| useAdMob.js         | `src/hooks/`                          | AdMob React Hook               |
| web assets          | `android/app/src/main/assets/public/` | Capacitor에서 제공하는 웹 파일 |

---

## ⚙️ 설정값 정리

| 항목                  | 값                                       |
| --------------------- | ---------------------------------------- |
| 패키지명 (Package ID) | `com.kennykim78.pigoutapp`               |
| 앱 이름               | `pigout-app`                             |
| AdMob App ID          | `ca-app-pub-1584652684739090~3106856740` |
| Rewarded Unit ID      | `ca-app-pub-1584652684739090/4014958744` |
| Min SDK Level         | 24                                       |
| Target SDK Level      | 36                                       |
| Compile SDK           | 36                                       |

---

## 🚀 배포 준비

### Play Store 배포 체크리스트

- [ ] 서명된 APK/AAB 생성
- [ ] App signing 키 안전하게 저장
- [ ] 버전 코드/이름 업데이트
- [ ] 스크린샷 및 앱 설명 준비
- [ ] 개인정보 보호정책 링크 준비
- [ ] AdMob 계정 활성화
- [ ] 광고 식별자 정책 확인

---

## 📞 문제 해결

### 문제 1: Android Studio에서 Gradle 오류

**해결:**

```bash
# Android 프로젝트 디렉토리에서
./gradlew clean
./gradlew build
```

### 문제 2: AdMob 광고가 표시되지 않음

**확인:**

1. AndroidManifest.xml에 Google Ads 메타데이터가 있는지 확인
2. MainActivity.java에 `MobileAds.initialize()` 호출이 있는지 확인
3. 테스트 기기로 등록했는지 확인
4. 광고 단위 ID가 올바른지 확인

### 문제 3: WebView에서 웹 자산이 로드되지 않음

**확인:**

1. dist/ 폴더에 파일이 있는지 확인
2. `npx cap sync android` 실행 후 rebuild
3. `capacitor.config.ts`의 `webDir` 값이 "dist"인지 확인

---

## 📚 참고 링크

- Capacitor 공식 문서: https://capacitorjs.com/docs
- AdMob 플러그인: https://capacitorjs.com/docs/plugins/community/admob
- Android Studio: https://developer.android.com/studio
- Google Mobile Ads SDK: https://developers.google.com/admob/android/quick-start

---

**마이그레이션 완료 일시:** 2025-01-XX
**상태:** ✅ 빌드 준비 완료
