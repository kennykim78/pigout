import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getUserProfile, getSelectedDiseases } from "../utils/deviceId";
import medieatSplashLogo from "../assets/images/medieat_logo_transparent.png";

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
    }, 4000); 

    return () => clearTimeout(timer);
  }, [navigate]);

  return (
    <div className="bg-[#FDF9ED] text-on-surface min-h-screen flex flex-col justify-center items-center font-headline relative overflow-hidden">
      {/* Background Soft Glow Gradients */}
      <div className="absolute top-[-10%] left-[-10%] w-[65%] h-[50%] bg-[#FD8003]/8 rounded-full blur-[100px]"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[45%] bg-[#ED9E5B]/10 rounded-full blur-[90px]"></div>

      <div className="z-10 flex flex-col items-center px-6">
        {/* MediEat Brand Splash Logo */}
        <img 
          src={medieatSplashLogo} 
          alt="메디잇(MediEat) 로고" 
          className="w-64 max-w-[280px] h-auto mb-6 drop-shadow-sm" 
        />

        {/* Tagline */}
        <p className="text-[19px] font-semibold text-[#4A5568] mb-14 text-center leading-relaxed font-body">
          음식과 약의 상호작용 분석, <br />
          <span className="text-[#FD8003] font-black tracking-tight">메디잇(MediEat)에서 안전하게!</span>
        </p>

        {/* Loading Spinner */}
        <div className="flex justify-center items-center">
          <div className="animate-spin rounded-full h-10 w-10 border-4 border-[#FD8003]/20 border-t-[#FD8003] shadow-sm"></div>
        </div>
      </div>

      <div className="absolute bottom-6 px-8 text-center w-full z-10">
        <p className="text-[12px] text-[#718096] leading-relaxed font-body">
          본 앱은 판단을 보조하는 수단이며,<br/>
          건강 관련 결정은 전문의와 상의해야 합니다.
        </p>
      </div>
    </div>
  );
};

export default IntroSplash;
