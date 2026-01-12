import { useState, useEffect } from "react";
import "./AuthRecommendationModal.scss";
import pigoutLogo from "../assets/images/pigout_logo.svg";

/**
 * 회원가입 권유 팝업
 *
 * @param {boolean} isOpen - 팝업 표시 여부
 * @param {function} onClose - 팝업 닫기 (취소)
 * @param {function} onContinue - 비회원으로 계속하기
 * @param {function} onSignup - 회원가입/로그인으로 이동
 */
const AuthRecommendationModal = ({ isOpen, onClose, onContinue, onSignup }) => {
  const [doNotShowToday, setDoNotShowToday] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setIsVisible(true);
      setDoNotShowToday(false);
    } else {
      setTimeout(() => setIsVisible(false), 300); // 애니메이션 시간 대기
    }
  }, [isOpen]);

  const handleContinue = () => {
    if (doNotShowToday) {
      // 오늘 하루 그만보기 설정 (24시간)
      const expiry = new Date().getTime() + 24 * 60 * 60 * 1000;
      localStorage.setItem("pigout_hide_auth_popup", expiry.toString());
    }
    onContinue();
  };

  const handleSignup = () => {
    // 회원가입 페이지로 이동 시에도 오늘 하루 안 보기 설정할지?
    // 보통 가입 의사가 있으므로 굳이 설정 안 해도 됨.
    onSignup();
  };

  if (!isVisible && !isOpen) return null;

  return (
    <div className={`auth-recommendation-modal ${isOpen ? "open" : ""}`}>
      <div className="modal-backdrop" onClick={onClose} />
      <div className="modal-content">
        <div className="modal-header">
          <img src={pigoutLogo} alt="PigOut" className="modal-logo" />
          <h3>
            잠깐! 소중한 기록을
            <br />
            잃어버릴 수 있어요 😢
          </h3>
        </div>

        <div className="modal-body">
          <p>
            기기를 변경하거나 앱을 삭제하면
            <br />
            작성한 글과 댓글이 사라질 수 있습니다.
            <br />
            <strong>회원가입</strong>을 하시면 안전하게 보관됩니다!
          </p>
        </div>

        <div className="modal-actions">
          <button className="btn-signup" onClick={handleSignup}>
            회원가입하고 안전하게 쓰기
          </button>
          <button className="btn-continue" onClick={handleContinue}>
            그냥 쓸래요
          </button>
        </div>

        <div className="modal-footer">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={doNotShowToday}
              onChange={(e) => setDoNotShowToday(e.target.checked)}
            />
            <span className="checkmark"></span>
            오늘 하루 그만보기
          </label>
        </div>
      </div>
    </div>
  );
};

export default AuthRecommendationModal;
