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
    console.log("[IntroSplash] Mounted. Current storage:", {
      userProfile: getUserProfile(),
      diseases: getSelectedDiseases(),
    });

    const timer = setTimeout(() => {
      const userProfile = getUserProfile();

      if (!userProfile) {
        console.log("[IntroSplash] No profile -> /profile");
        navigate("/profile");
        return;
      }

      const diseases = getSelectedDiseases();
      if (diseases.length === 0) {
        console.log("[IntroSplash] No diseases -> /select");
        navigate("/select");
      } else {
        console.log("[IntroSplash] All set -> /main");
        navigate("/main");
      }
    }, 1000); // 1초로 단축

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
