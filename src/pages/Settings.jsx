import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { getCurrentUser, updateUserProfile } from "../services/api";
import {
  getUserProfile,
  getSelectedDiseases,
  saveUserProfile,
} from "../utils/deviceId";
import "./Settings.scss";

const Settings = () => {
  const navigate = useNavigate();
  const { user, logout, isAuthenticated } = useAuthStore();
  const deviceId = localStorage.getItem("pigout_device_id");

  // 사용자 프로필 데이터 (로컬 상태)
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // 설정 상태
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [showNicknameModal, setShowNicknameModal] = useState(false);
  const [newNickname, setNewNickname] = useState("");

  // 초기화
  useEffect(() => {
    loadSettings();
    loadProfile();
  }, [isAuthenticated, user]);

  const loadProfile = async () => {
    setLoading(true);
    try {
      let profileData = null;

      // 1. 로그인 상태면 API에서 데이터 가져오기
      if (isAuthenticated) {
        try {
          const response = await getCurrentUser();
          profileData = response?.data || response;
        } catch (e) {
          console.warn("API profile fetch failed, falling back to local/store");
          // API 실패 시 스토어의 user 데이터 사용 시도
          if (user) profileData = { ...user };
        }
      }

      // 2. 데이터가 없거나(게스트 포함) API 실패 시 로컬 스토리지 데이터 병합
      const localProfile = getUserProfile();
      const localDiseases = getSelectedDiseases();

      if (!profileData) {
        // 완전 게스트 모드
        profileData = {
          nickname: localProfile?.nickname || "게스트",
          age: localProfile?.age,
          gender:
            localProfile?.gender === "male"
              ? "남성"
              : localProfile?.gender === "female"
              ? "여성"
              : localProfile?.gender,
          diseases: localDiseases,
        };
      } else {
        // 로그인 상태지만 일부 정보가 로컬에만 있을 수 있음 (동기화 전)
        // 여기서는 API 데이터를 우선하되, 필요한 경우 병합 로직 추가 가능
        // 현재는 API 데이터를 그대로 사용
      }

      setProfile(profileData);
    } catch (error) {
      console.error("Failed to load profile:", error);
    } finally {
      setLoading(false);
    }
  };

  const loadSettings = () => {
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
    if (confirm("로그아웃 하시겠습니까?")) {
      logout();
      alert("로그아웃 되었습니다.");
      // 상태 갱신을 위해 리로드 또는 프로필 재로드
      loadProfile();
    }
  };

  const handleEditNickname = () => {
    // 게스트도 로컬 닉네임 수정 가능하게 할지?
    // "로그인 시 정보 보관"이 목적이므로, 게스트는 수정해도 로컬에만 저장됨을 암시
    // 여기서는 일단 모두 수정 모달 열기 허용 (저장 시 분기)
    setNewNickname(profile?.nickname || user?.nickname || "");
    setShowNicknameModal(true);
  };

  const handleSaveNickname = async () => {
    const trimmedNickname = newNickname.trim();
    if (!trimmedNickname) {
      alert("닉네임을 입력해주세요.");
      return;
    }

    if (isAuthenticated) {
      try {
        await updateUserProfile({ nickname: trimmedNickname });
        await loadProfile();
        setShowNicknameModal(false);
        alert("닉네임이 변경되었습니다.");
      } catch (error) {
        alert("닉네임 변경 실패: " + (error.message || "알 수 없는 오류"));
      }
    } else {
      // 게스트: 로컬 스토리지 업데이트
      const currentLocal = getUserProfile() || {};
      saveUserProfile({ ...currentLocal, nickname: trimmedNickname });

      // 화면 갱신
      setProfile((prev) => ({ ...prev, nickname: trimmedNickname }));
      setShowNicknameModal(false);
      alert("닉네임이 변경되었습니다. (기기에만 저장됨)");
    }
  };

  const handleProfileUpdate = (path) => {
    // 게스트도 정보 수정 페이지 접근 가능 (로컬 데이터 수정)
    navigate(path, { state: { fromSettings: true } });
  };

  // Display Helper Logic
  const displayName = profile?.nickname || "게스트";
  const displayAge = profile?.age || "-";
  const displayGender = profile?.gender || "-";
  const displayDiseases =
    profile?.diseases && profile.diseases.length > 0
      ? profile.diseases.join(", ")
      : "없음";

  const authProvider = localStorage.getItem("auth_provider");
  const displayProvider = authProvider ? authProvider.toUpperCase() : "EMAIL";
  const displayEmail = user?.username || user?.email || "";

  return (
    <div className="settings">
      <header className="settings__header">
        <button className="settings__back-btn" onClick={() => navigate(-1)}>
          <span className="material-symbols-rounded">arrow_back</span>
        </button>
        <h1 className="settings__title">설정</h1>
        <div style={{ width: "40px" }}></div>
      </header>

      <div className="settings__content">
        {/* =========================================
            계정 관리 섹션 (사용자 요청 핵심 기능)
           ========================================= */}
        <section className="settings__section">
          <h2 className="settings__section-title">계정 관리</h2>

          {!isAuthenticated ? (
            // 게스트일 때: 로그인/회원가입 버튼 표시
            <button
              className="settings__menu-item login-highlight"
              onClick={() => navigate("/login")}
            >
              <span className="material-symbols-rounded icon">login</span>
              <span className="text">로그인 / 회원가입</span>
              <span className="material-symbols-rounded arrow">
                chevron_right
              </span>
            </button>
          ) : (
            // 로그인 상태일 때: 계정 정보 및 로그아웃 버튼 표시
            <div className="settings__login-info-container">
              <div className="settings__menu-item no-hover">
                <span className="material-symbols-rounded icon">
                  account_circle
                </span>
                <div className="text-col">
                  <span className="text">로그인된 계정</span>
                  <span className="sub-text">
                    {displayEmail || displayName}
                    {authProvider && (
                      <span className="provider-badge">{displayProvider}</span>
                    )}
                  </span>
                </div>
              </div>
              <button
                className="settings__menu-item logout-btn"
                onClick={handleLogout}
              >
                <span className="material-symbols-rounded icon">logout</span>
                <span className="text">로그아웃</span>
              </button>
            </div>
          )}
        </section>

        {/* =========================================
            내 정보 섹션 (기존 리스트 스타일 복원)
           ========================================= */}
        <section className="settings__section">
          <h2 className="settings__section-title">내 정보</h2>

          <div className="settings__profile-detail-list">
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

          <button className="settings__menu-item" onClick={handleEditNickname}>
            <span className="material-symbols-rounded icon">edit</span>
            <span className="text">닉네임 수정</span>
            <span className="material-symbols-rounded arrow">
              chevron_right
            </span>
          </button>

          <button
            className="settings__menu-item"
            onClick={() => handleProfileUpdate("/profile")}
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
            onClick={() => handleProfileUpdate("/select")}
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

        {/* 앱 설정 섹션 */}
        <section className="settings__section">
          <h2 className="settings__section-title">앱 설정</h2>
          <div
            className="settings__menu-item"
            onClick={handleNotificationToggle}
          >
            <span className="material-symbols-rounded icon">notifications</span>
            <span className="text">알림 설정</span>
            <div className="toggle">
              <input type="checkbox" checked={notificationsEnabled} readOnly />
              <label></label>
            </div>
          </div>
        </section>

        {/* 정보 섹션 */}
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
            <span>현재 버전 v1.0.0</span>
          </div>
        </section>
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
              placeholder="새로운 닉네임"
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
                저장
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Settings;
