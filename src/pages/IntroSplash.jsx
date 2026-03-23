import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getUserProfile, getSelectedDiseases } from "../utils/deviceId";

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
    <div className="bg-surface-container-lowest text-on-surface min-h-screen flex flex-col justify-center items-center font-headline relative overflow-hidden">
      {/* Background Soft Gradients */}
      <div className="absolute top-[-10%] left-[-10%] w-[60%] h-[50%] bg-secondary-fixed/30 rounded-full blur-[100px]"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[40%] bg-tertiary-fixed/20 rounded-full blur-[80px]"></div>

      <div className="z-10 flex flex-col items-center">
        {/* App Logo/Name */}
        <h1 className="text-6xl font-extrabold text-[#1c1b1b] tracking-tight mb-2">
          Che-check
        </h1>
        <h2 className="text-xl font-bold text-secondary tracking-widest mb-10">
          체체크
        </h2>

        {/* Tagline */}
        <p className="text-[20px] font-semibold text-on-surface-variant mb-16 text-center leading-relaxed">
          사진 한 장으로, <br />
          <span className="text-secondary opacity-90">내 몸을 체크</span>
        </p>

        {/* Loading Spinner */}
        <div className="flex justify-center items-center">
          <div className="animate-spin rounded-full h-10 w-10 border-t-4 border-b-4 border-secondary/80"></div>
        </div>
      </div>

      <div className="absolute bottom-6 px-8 text-center w-full z-10">
        <p className="text-[12px] text-on-surface-variant/70 leading-relaxed font-body">
          본 앱은 판단을 보조하는 수단이며,<br/>
          건강 관련 결정은 전문의와 상의해야 합니다.
        </p>
      </div>
    </div>
  );
};

export default IntroSplash;
