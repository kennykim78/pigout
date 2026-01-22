import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "./IntroSplash.scss";
import pigoutLogo from "../assets/images/pigout_logo.svg";
import pigoutAni from "../assets/images/pigout_ani.mp4";
import { getUserProfile, getSelectedDiseases } from "../utils/deviceId";
import GradientBubbles from "../components/GradientBubbles";

const IntroSplash = () => {
  const navigate = useNavigate();

  useEffect(() => {
    // 테스트용: 자동 이동 비활성화

    const timer = setTimeout(() => {
      // 1. 나이/성별 정보 확인
      const userProfile = getUserProfile();

      if (!userProfile) {
        // 나이/성별 정보 없음 → 프로필 입력 페이지로
        console.log("[IntroSplash] 프로필 정보 없음 → ProfileSetup 이동");
        navigate("/profile");
        return;
      }

      // 2. 질병 정보 확인
      const diseases = getSelectedDiseases();

      if (diseases.length === 0) {
        // 질병 정보 없음 → 질병 선택 페이지로
        console.log("[IntroSplash] 질병 정보 없음 → SelectOption 이동");
        navigate("/select");
      } else {
        // 모든 정보 있음 → 메인으로
        console.log("[IntroSplash] 온보딩 완료 → Main 이동");
        navigate("/main");
      }
    }, 5000); // 5초로 단축

    return () => clearTimeout(timer);
  }, [navigate]);

  return (
    <div className="intro-splash">
      <div className="intro-splash__container">
        <div className="intro-splash__logo-section">
          <div className="intro-splash__logo-mask">
            <div className="intro-splash__logo-aurora">
              <GradientBubbles className="intro-splash__gradient-container" />
            </div>
          </div>
        </div>

        <div className="intro-splash__text-section">
          <h1 className="intro-splash__tagline">건강하고 즐거운 식사의 시작</h1>
        </div>

        <div className="intro-splash__video-section">
          <video
            className="intro-splash__video"
            autoPlay
            muted
            loop
            playsInline
          >
            <source src={pigoutAni} type="video/mp4" />
          </video>
          <div className="intro-splash__disclaimer">
            <p>
              본 앱은 의료 조언을 제공하지 않으며, 모든 건강 관련 결정은 반드시
              전문의와 상의해야 합니다. 본 앱의 정보는 참고용으로만 제공됩니다.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default IntroSplash;
