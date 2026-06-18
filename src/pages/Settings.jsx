import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getUserProfile, getSelectedDiseases } from "../utils/deviceId";
import { getMyMedicines } from "../services/api";

const Settings = () => {
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [medicineCount, setMedicineCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const localProfile = getUserProfile();
      const localDiseases = getSelectedDiseases();

      const genderLabel =
        localProfile?.gender === "male"
          ? "남성"
          : localProfile?.gender === "female"
            ? "여성"
            : localProfile?.gender || "-";

      setProfile({
        age: localProfile?.age,
        gender: genderLabel,
        diseases: localDiseases || [],
      });

      try {
        const medicines = await getMyMedicines(true);
        setMedicineCount(Array.isArray(medicines) ? medicines.length : 0);
      } catch {
        setMedicineCount(0);
      }
    } catch (error) {
      console.error("설정 로드 실패:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleProfileUpdate = (path) => {
    navigate(path, { state: { fromSettings: true } });
  };

  const displayAge = profile?.age ? `${profile.age}세` : "-";
  const displayGender = profile?.gender || "-";
  const displayDiseases =
    profile?.diseases?.length > 0 ? profile.diseases.join(", ") : "없음";

  const MenuItem = ({ label, value, onClick }) => (
    <button
      onClick={onClick}
      className="flex items-center justify-between w-full min-h-[72px] px-4 hover:bg-surface-container transition-colors cursor-pointer group border-b border-outline-variant/10 last:border-b-0"
    >
      <span className="text-on-surface text-[18px] font-medium text-left">
        {label}
      </span>
      <div className="flex items-center gap-2 shrink-0 ml-2">
        {value && (
          <span className="text-secondary font-semibold text-[16px] text-right max-w-[140px] truncate">
            {value}
          </span>
        )}
        <span className="material-symbols-outlined text-outline text-[20px]">
          chevron_right
        </span>
      </div>
    </button>
  );

  return (
    <div className="bg-surface-container-lowest text-on-surface min-h-screen flex flex-col font-body">
      {/* TopAppBar */}
      <header className="bg-surface-container-low/70 backdrop-blur-md sticky top-0 z-50 flex items-center w-full px-6 h-16">
        <div className="flex items-center gap-4 w-full">
          <button
            onClick={() => navigate(-1)}
            aria-label="뒤로가기"
            className="hover:bg-surface-container transition-colors p-2 rounded-full active:scale-95 duration-200"
          >
            <span className="material-symbols-outlined text-primary text-[24px]">
              arrow_back
            </span>
          </button>
          <h1 className="font-headline text-[24px] font-bold text-on-surface">
            내 정보
          </h1>
        </div>
      </header>

      <main className="flex-1 max-w-lg mx-auto w-full px-6 py-8 space-y-10">
        {loading ? (
          <div className="text-center py-16 text-on-surface-variant">
            불러오는 중...
          </div>
        ) : (
          <>
            {/* Profile Section */}
            <section>
              <h2 className="text-on-surface-variant font-bold text-[15px] mb-3 px-1 uppercase tracking-wider">
                내 프로필
              </h2>
              <div className="bg-surface-container-lowest rounded-2xl overflow-hidden shadow-sm border border-outline-variant/20">
                <MenuItem
                  label="나이 / 성별"
                  value={`${displayAge}, ${displayGender}`}
                  onClick={() => handleProfileUpdate("/profile")}
                />
                <MenuItem
                  label="보유 질환"
                  value={displayDiseases}
                  onClick={() => handleProfileUpdate("/select")}
                />
                <MenuItem
                  label="내 복용약"
                  value={`${medicineCount}개 등록`}
                  onClick={() => navigate("/medicine/add")}
                />
              </div>
            </section>

            {/* App Info Section */}
            <section>
              <h2 className="text-on-surface-variant font-bold text-[15px] mb-3 px-1 uppercase tracking-wider">
                앱 정보
              </h2>
              <div className="bg-surface-container-lowest rounded-2xl overflow-hidden shadow-sm border border-outline-variant/20">
                <MenuItem
                  label="분석 이력"
                  onClick={() => navigate("/settings/history")}
                />
                <MenuItem
                  label="이용약관"
                  onClick={() => window.open("/terms", "_blank")}
                />
                <MenuItem
                  label="개인정보처리방침"
                  onClick={() => window.open("/privacy", "_blank")}
                />
              </div>
            </section>
          </>
        )}
      </main>

      {/* Version Footer */}
      <footer className="pb-12 pt-4 text-center">
        <p className="text-on-surface-variant text-[12px] font-medium opacity-60">
          Checkyak v1.0.0
        </p>
      </footer>
    </div>
  );
};

export default Settings;
