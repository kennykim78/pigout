import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  getUserProfile,
  getSelectedDiseases,
  clearAllLocalData,
} from "../utils/deviceId";
import { getMyMedicines, deleteMyData } from "../services/api";
import { APP_NAME, APP_VERSION } from "../config/appInfo";
import ConfirmModal from "../components/ConfirmModal";
import AppAlertModal from "../components/AppAlertModal";

const Settings = () => {
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [medicineCount, setMedicineCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [alertMsg, setAlertMsg] = useState(null);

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

  /**
   * 내 데이터 전체 삭제.
   * 서버(분석 이력·복용약·활동 기록)와 기기 로컬 저장분을 함께 지운다.
   * 서버 삭제가 실패하면 로컬은 건드리지 않는다 — 기기 ID 를 먼저 날리면
   * 서버에 남은 데이터를 다시 찾아가 지울 방법이 없어지기 때문이다.
   */
  const handleDeleteAllData = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteMyData();
      clearAllLocalData();
      setShowDeleteConfirm(false);
      setAlertMsg(
        "모든 데이터가 삭제되었습니다.\n앱을 처음 상태로 다시 시작합니다.",
      );
    } catch (error) {
      console.error("데이터 삭제 실패:", error);
      setShowDeleteConfirm(false);
      setAlertMsg(
        "데이터 삭제에 실패했습니다.\n네트워크 상태를 확인하고 다시 시도해 주세요.\n계속 실패하면 kenny@wemeet.co.kr 로 알려주세요.",
      );
    } finally {
      setDeleting(false);
    }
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
                  onClick={() => navigate("/terms")}
                />
                <MenuItem
                  label="개인정보처리방침"
                  onClick={() => navigate("/privacy")}
                />
                <MenuItem
                  label="정보 출처 및 고지"
                  onClick={() => navigate("/sources")}
                />
              </div>
            </section>

            {/* 데이터 관리 — Google Play 사용자 데이터 정책상 인앱 삭제 경로 필수 */}
            <section>
              <h2 className="text-on-surface-variant font-bold text-[15px] mb-3 px-1 uppercase tracking-wider">
                내 데이터
              </h2>
              <div className="bg-surface-container-lowest rounded-2xl overflow-hidden shadow-sm border border-outline-variant/20">
                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  className="flex items-center justify-between w-full min-h-[72px] px-4 hover:bg-surface-container transition-colors cursor-pointer"
                >
                  <span className="text-error text-[18px] font-medium text-left">
                    내 데이터 전체 삭제
                  </span>
                  <span className="material-symbols-outlined text-error text-[20px]">
                    delete_forever
                  </span>
                </button>
              </div>
              <p className="mt-3 px-1 text-[13px] leading-relaxed text-on-surface-variant">
                분석 이력, 등록한 복용약, 프로필(나이·성별·질환)을 서버와 기기에서
                모두 삭제합니다. 삭제 후에는 되돌릴 수 없습니다.
              </p>
            </section>
          </>
        )}
      </main>

      {/* Version Footer */}
      <footer className="pb-12 pt-4 text-center">
        <p className="text-on-surface-variant text-[12px] font-medium opacity-60">
          {APP_NAME} v{APP_VERSION}
        </p>
      </footer>

      <ConfirmModal
        open={showDeleteConfirm}
        title="내 데이터를 모두 삭제할까요?"
        message={
          "분석 이력, 등록한 복용약, 프로필 정보가\n서버와 기기에서 완전히 삭제됩니다.\n이 작업은 되돌릴 수 없습니다."
        }
        confirmText="삭제"
        danger
        busy={deleting}
        onConfirm={handleDeleteAllData}
        onCancel={() => setShowDeleteConfirm(false)}
      />

      <AppAlertModal
        isOpen={!!alertMsg}
        message={alertMsg || ""}
        onClose={() => {
          const wasDeleted = alertMsg?.includes("삭제되었습니다");
          setAlertMsg(null);
          // 삭제 성공 시에만 초기 화면으로. 실패 시에는 설정 화면에 남는다.
          if (wasDeleted) navigate("/", { replace: true });
        }}
      />
    </div>
  );
};

export default Settings;
