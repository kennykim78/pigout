import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import "./SignupPage.scss";

const SignupPage = () => {
  const navigate = useNavigate();
  // const { login } = useAuthStore();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);

  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const handleSignup = async (e) => {
    e.preventDefault();

    // 유효성 검사
    if (!email.includes("@")) {
      setEmailError("올바른 이메일 형식이 아닙니다.");
      return;
    } else {
      setEmailError("");
    }

    if (password.length < 6) {
      setPasswordError("비밀번호는 6자 이상이어야 합니다.");
      return;
    }

    if (password !== confirmPassword) {
      setPasswordError("비밀번호가 일치하지 않습니다.");
      return;
    } else {
      setPasswordError("");
    }

    if (!agreed) {
      alert("이용약관에 동의해주세요.");
      return;
    }

    setLoading(true);

    try {
      // TODO: 실제 회원가입 API 호출
      console.log("Signup attempt:", { email, nickname });

      setTimeout(() => {
        alert("회원가입 기능은 준비 중입니다. 비회원으로 먼저 이용해보세요!");
        // navigate("/login"); // 가입 성공 시 로그인 페이지로
        setLoading(false);
      }, 1000);
    } catch (error) {
      console.error("Signup failed:", error);
      alert("회원가입에 실패했습니다.");
      setLoading(false);
    }
  };

  return (
    <div className="signup-page">
      <header className="signup-header">
        <button className="back-btn" onClick={() => navigate(-1)}>
          <span className="material-symbols-rounded">arrow_back</span>
        </button>
        <h1>회원가입</h1>
        <div className="placeholder"></div>
      </header>

      <form className="signup-form" onSubmit={handleSignup}>
        <div className="form-group">
          <label>이메일</label>
          <div className="input-row">
            <input
              type="email"
              placeholder="example@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          {emailError && <p className="error-msg">{emailError}</p>}
        </div>

        <div className="form-group">
          <label>비밀번호</label>
          <input
            type="password"
            placeholder="6자 이상 입력"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <div className="form-group">
          <label>비밀번호 확인</label>
          <input
            type="password"
            placeholder="비밀번호 다시 입력"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
          {passwordError && <p className="error-msg">{passwordError}</p>}
        </div>

        <div className="form-group">
          <label>닉네임</label>
          <input
            type="text"
            placeholder="앱에서 사용할 닉네임"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            required
          />
        </div>

        <div className="terms-section">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
            />
            <span className="checkmark"></span>
            <span>(필수) 서비스 이용약관 및 개인정보 처리방침 동의</span>
          </label>
        </div>

        <button type="submit" className="signup-btn" disabled={loading}>
          {loading ? "가입 중..." : "가입하기"}
        </button>

        <div className="login-link">
          이미 계정이 있으신가요? <Link to="/login">로그인</Link>
        </div>
      </form>
    </div>
  );
};

export default SignupPage;
