import { Outlet } from "react-router-dom";
import "./SharedLayout.scss";

const SharedLayout = () => {
  // 앱 스토어 링크 (실제 앱 스토어 URL로 교체 필요)
  const APP_STORE_URL = "https://apps.apple.com/app/pigout"; // iOS
  const PLAY_STORE_URL =
    "https://play.google.com/store/apps/details?id=com.pigout"; // Android

  const handleInstallApp = () => {
    // iOS/Android 구분하여 적절한 스토어로 이동
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isAndroid = /Android/.test(navigator.userAgent);

    if (isIOS) {
      window.open(APP_STORE_URL, "_blank");
    } else if (isAndroid) {
      window.open(PLAY_STORE_URL, "_blank");
    } else {
      // 데스크톱이거나 구분 불가 시 홈페이지로
      window.location.href = "/";
    }
  };

  return (
    <div className="shared-layout">
      <div className="shared-layout__content">
        <Outlet />
      </div>

      {/* 앱 설치 유도 배너 */}
      <div className="shared-layout__banner">
        <div className="banner-logo">
          <span className="logo-icon">🐷</span>
          <span className="logo-text">먹어도돼지</span>
        </div>
        <div className="banner-text">
          <p className="main-text">나도 내 음식 분석받고 싶다면?</p>
          <p className="sub-text">지금 바로 앱을 설치하세요!</p>
        </div>
        <button className="install-btn" onClick={handleInstallApp}>
          <span className="install-btn__icon">📱</span>
          <span className="install-btn__text">앱 설치하기</span>
        </button>
      </div>
    </div>
  );
};

export default SharedLayout;
