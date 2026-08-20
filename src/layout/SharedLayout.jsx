import { Outlet } from "react-router-dom";

const SharedLayout = () => {
  // 현재 정식 배포 스토어는 Google Play 단일. iOS 앱은 미출시이므로 링크하지 않는다.
  const PLAY_STORE_URL =
    "https://play.google.com/store/apps/details?id=com.checkyak.app.official";

  const handleInstallApp = () => {
    window.open(PLAY_STORE_URL, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="min-h-screen pb-[100px] bg-[#f8f9fa]">
      <div className="w-full">
        <Outlet />
      </div>

      {/* 앱 설치 유도 배너 */}
      <div className="fixed bottom-0 left-0 w-full bg-gradient-to-br from-[#1a1a1a] to-[#2d2d2d] py-4 px-5 flex items-center gap-3 z-[1000] shadow-[0_-4px_20px_rgba(0,0,0,0.2)] backdrop-blur-md">
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-rounded text-[26px] text-secondary-container">
            check_circle
          </span>
          <span className="text-[14px] font-[800] text-white hidden min-[400px]:block">
            체크약
          </span>
        </div>
        <div className="flex-1 text-white flex flex-col">
          <p className="text-[14px] font-bold m-0 mb-[2px]">
            내 음식·약도 안전한지 확인하고 싶다면?
          </p>
          <p className="text-[11px] text-[#aaa] m-0">지금 바로 앱을 설치하세요!</p>
        </div>
        <button
          className="flex items-center gap-1.5 bg-gradient-to-br from-[#FFD700] to-[#ffc800] text-black border-none py-3 px-5 rounded-full text-[14px] font-bold cursor-pointer transition-all duration-200 whitespace-nowrap shadow-[0_4px_15px_rgba(255,200,0,0.3)] hover:scale-105 hover:shadow-[0_6px_20px_rgba(255,200,0,0.4)] active:scale-95"
          onClick={handleInstallApp}
        >
          <span className="material-symbols-rounded text-[18px]">download</span>
          <span>앱 설치하기</span>
        </button>
      </div>
    </div>
  );
};

export default SharedLayout;
