import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { getCurrentUser, updateUserProfile } from "../services/api";
import {
  getUserProfile,
  getSelectedDiseases,
  saveUserProfile,
  saveSelectedDiseases,
} from "../utils/deviceId";
import "./Settings.scss";

const Settings = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const deviceId = localStorage.getItem("pigout_device_id");

  // 사용자 프로필 데이터
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // 설정 상태
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [showNicknameModal, setShowNicknameModal] = useState(false);
  const [newNickname, setNewNickname] = useState("");

  // 프로필 로드
  useEffect(() => {
    loadProfile();
    loadSettings();
  }, []);

  const loadProfile = async () => {
    try {
      const response = await getCurrentUser();
      console.log("[Settings] API 응답:", response);

      // API 응답 구조: { success: true, data: { userId, nickname, ... } }
      const profileData = response?.data || response;
      console.log("[Settings] 프로필 데이터:", profileData);
      setProfile(profileData);

      // DB 데이터가 있으면 로컬 저장소도 동기화
      if (profileData) {
        // 나이/성별 동기화
        if (profileData.age && profileData.gender) {
          const currentYear = new Date().getFullYear();
          const birthYear = currentYear - profileData.age;
          // 로컬 저장 형식: male/female
          const genderLocal =
            profileData.gender === "남성"
              ? "male"
              : profileData.gender === "여성"
              ? "female"
              : profileData.gender;
          saveUserProfile({
            birthYear,
            gender: genderLocal,
            age: profileData.age,
          });
          console.log("[Settings] 로컬 프로필 동기화:", {
            birthYear,
            gender: genderLocal,
            age: profileData.age,
          });
        }

        // 질병 정보 동기화
        if (profileData.diseases && profileData.diseases.length > 0) {
          saveSelectedDiseases(profileData.diseases);
          console.log(
            "[Settings] 로컬 질병 정보 동기화:",
            profileData.diseases
          );
        }
      }
    } catch (error) {
      console.error("Failed to load profile:", error);
      // DB 로드 실패 시 로컬 데이터 사용
      const localProfile = getUserProfile();
      const localDiseases = getSelectedDiseases();
      if (localProfile || localDiseases.length > 0) {
        setProfile({
          age: localProfile?.age,
          gender:
            localProfile?.gender === "male"
              ? "남성"
              : localProfile?.gender === "female"
              ? "여성"
              : localProfile?.gender,
          diseases: localDiseases,
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const loadSettings = () => {
    // localStorage에서 설정 불러오기
    const savedNotifications = localStorage.getItem("pigout_notifications");

    if (savedNotifications !== null) {
      setNotificationsEnabled(savedNotifications === "true");
    }
  };

  const handleNotificationToggle = () => {
    const newValue = !notificationsEnabled;
    setNotificationsEnabled(newValue);
    localStorage.setItem("pigout_notifications", String(newValue));
  };

  const handleLogout = () => {
    if (confirm("정말 로그아웃 하시겠습니까?")) {
      logout();
      navigate("/");
    }
  };

  const handleDeleteAccount = () => {
    if (
      confirm(
        "정말 회원 탈퇴를 하시겠습니까?\n\n모든 데이터가 삭제되며 복구할 수 없습니다."
      )
    ) {
      // TODO: 회원 탈퇴 API 호출
      alert("회원 탈퇴 기능은 준비 중입니다.");
    }
  };

  // 닉네임 수정 핸들러
  const handleEditNickname = () => {
    setNewNickname(profile?.nickname || user?.nickname || "");
    setShowNicknameModal(true);
  };

  const handleSaveNickname = async () => {
    const trimmedNickname = newNickname.trim();
    if (!trimmedNickname) {
      alert("닉네임을 입력해주세요.");
      return;
    }
    console.log("[Settings] 닉네임 변경 시도:", trimmedNickname);
    try {
      const result = await updateUserProfile({ nickname: trimmedNickname });
      console.log("[Settings] 닉네임 변경 API 응답:", result);
      await loadProfile(); // 프로필 새로고침
      setShowNicknameModal(false);
      alert("닉네임이 변경되었습니다.");
    } catch (error) {
      console.error("[Settings] 닉네임 변경 실패:", error);
      console.error(
        "[Settings] 에러 상세:",
        error.response?.data || error.message
      );
      alert("닉네임 변경에 실패했습니다.");
    }
  };

  // 사용자 정보 표시 (DB 우선, 로컬 폴백)
  const localProfile = getUserProfile();
  const localDiseases = getSelectedDiseases();

  const displayName =
    profile?.nickname || user?.full_name || user?.nickname || "먹어도돼지";
  const displayAge = profile?.age || localProfile?.age || "-";
  const displayGender =
    profile?.gender ||
    (localProfile?.gender === "male"
      ? "남성"
      : localProfile?.gender === "female"
      ? "여성"
      : localProfile?.gender) ||
    "-";
  const displayDiseases =
    (profile?.diseases?.length > 0
      ? profile.diseases
      : localDiseases.length > 0
      ? localDiseases
      : []
    ).join(", ") || "없음";

  return (
    <div className="settings">
      <header className="settings__header">
        <button className="settings__back-btn" onClick={() => navigate(-1)}>
          <span className="material-symbols-rounded">arrow_back</span>
        </button>
        <h1 className="settings__title">설정</h1>
        <div style={{ width: "44px" }}></div>
      </header>

      <div className="settings__content">
        <section className="settings__section">
          <h2 className="settings__section-title">내 정보</h2>

          {loading ? (
            <div className="settings__loading">불러오는 중...</div>
          ) : (
            <div className="settings__profile-info">
              <div className="settings__info-row">
                <span className="label">닉네임</span>
                <span className="value">{displayName}</span>
              </div>
              <div className="settings__info-row">
                <span className="label">나이</span>
                <span className="value">
                  {displayAge !== "-" ? `${displayAge}세` : "-"}
                </span>
              </div>
              <div className="settings__info-row">
                <span className="label">성별</span>
                <span className="value">{displayGender}</span>
              </div>
              <div className="settings__info-row">
                <span className="label">보유 질환</span>
                <span className="value diseases">{displayDiseases}</span>
              </div>
              <div className="settings__info-row">
                <span className="label">기기 ID</span>
                <span className="value device-id">
                  {deviceId?.substring(0, 8) || "-"}
                </span>
              </div>
            </div>
          )}

          <button className="settings__menu-item" onClick={handleEditNickname}>
            <span className="material-symbols-rounded icon">edit</span>
            <span className="text">닉네임 수정</span>
            <span className="material-symbols-rounded arrow">
              chevron_right
            </span>
          </button>

          <button
            className="settings__menu-item"
            onClick={() =>
              navigate("/profile", { state: { fromSettings: true } })
            }
          >
            <span className="material-symbols-rounded icon">
              accessibility_new
            </span>
            <span className="text">나이/성별 수정</span>
            <span className="material-symbols-rounded arrow">
              chevron_right
            </span>
          </button>

          <button
            className="settings__menu-item"
            onClick={() =>
              navigate("/select", { state: { fromSettings: true } })
            }
          >
            <span className="material-symbols-rounded icon">
              medical_information
            </span>
            <span className="text">질병 정보 수정</span>
            <span className="material-symbols-rounded arrow">
              chevron_right
            </span>
          </button>
        </section>

        <section className="settings__section">
          <h2 className="settings__section-title">앱 설정</h2>
          <div
            className="settings__menu-item"
            onClick={handleNotificationToggle}
          >
            <span className="material-symbols-rounded icon">notifications</span>
            <span className="text">알림 설정</span>
            <div className="toggle">
              <input
                type="checkbox"
                id="noti-toggle"
                checked={notificationsEnabled}
                onChange={handleNotificationToggle}
              />
              <label htmlFor="noti-toggle"></label>
            </div>
          </div>
        </section>

        <section className="settings__section">
          <h2 className="settings__section-title">정보</h2>
          <button
            className="settings__menu-item"
            onClick={() => window.open("/terms", "_blank")}
          >
            <span className="material-symbols-rounded icon">description</span>
            <span className="text">서비스 이용약관</span>
            <span className="material-symbols-rounded arrow">
              chevron_right
            </span>
          </button>
          <button
            className="settings__menu-item"
            onClick={() => window.open("/privacy", "_blank")}
          >
            <span className="material-symbols-rounded icon">lock</span>
            <span className="text">개인정보 처리방침</span>
            <span className="material-symbols-rounded arrow">
              chevron_right
            </span>
          </button>
          <div className="settings__version">
            <span>현재 버전</span>
            <span>v1.0.0</span>
          </div>
        </section>

        <button className="settings__logout-btn" onClick={handleLogout}>
          <span className="material-symbols-rounded">logout</span>
          로그아웃
        </button>

        <button
          className="settings__delete-account-btn"
          onClick={handleDeleteAccount}
        >
          회원 탈퇴
        </button>
      </div>

      {/* 닉네임 수정 모달 */}
      {showNicknameModal && (
        <div
          className="settings__modal-overlay"
          onClick={() => setShowNicknameModal(false)}
        >
          <div
            className="settings__modal-content"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>닉네임 변경</h3>
            <input
              type="text"
              value={newNickname}
              onChange={(e) => setNewNickname(e.target.value)}
              placeholder="새로운 닉네임 입력"
              maxLength={10}
            />
            <div className="modal-actions">
              <button
                className="cancel"
                onClick={() => setShowNicknameModal(false)}
              >
                취소
              </button>
              <button className="confirm" onClick={handleSaveNickname}>
                변경
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Settings;
