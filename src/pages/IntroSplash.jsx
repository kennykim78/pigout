import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getUserProfile, getSelectedDiseases } from "../utils/deviceId";
import checkyakLogo from "../assets/images/checkyak_logo.png";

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
    <div className="bg-[#EF3024] text-white min-h-screen flex flex-col justify-center items-center font-headline relative overflow-hidden">
      {/* Background Soft Gradients (White tint for depth) */}
      <div className="absolute top-[-10%] left-[-10%] w-[60%] h-[50%] bg-white/10 rounded-full blur-[100px]"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[40%] bg-black/10 rounded-full blur-[80px]"></div>

      <div className="z-10 flex flex-col items-center">
        {/* App Logo/Name - Horn '약' Logo PNG */}
        <img 
          src={checkyakLogo} 
          alt="Checkyak Logo" 
          className="w-48 max-w-[200px] h-auto mb-6 drop-shadow-2xl rounded-3xl" 
        />

        {/* Tagline */}
        <p className="text-[20px] font-semibold text-white/90 mb-16 text-center leading-relaxed">
          음식과 약의 상호작용 분석, <br />
          <span className="text-white font-extrabold drop-shadow-sm">Checkyak에서 안전하게!</span>
        </p>

        {/* Loading Spinner */}
        <div className="flex justify-center items-center">
          <div className="animate-spin rounded-full h-10 w-10 border-t-4 border-b-4 border-white/80 shadow-sm"></div>
        </div>
      </div>

      <div className="absolute bottom-6 px-8 text-center w-full z-10">
        <p className="text-[12px] text-white/70 leading-relaxed font-body">
          본 앱은 판단을 보조하는 수단이며,<br/>
          건강 관련 결정은 전문의와 상의해야 합니다.
        </p>
      </div>
    </div>
  );
};

export default IntroSplash;
