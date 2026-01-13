import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import "./SignupPage.scss";
import pigoutLogo from "../assets/images/pigout_logo.svg";

const SignupPage = () => {
  const navigate = useNavigate();
  const { login } = useAuthStore();

  // Step 1: Method Selection, Step 2: Email Form
  const [step, setStep] = useState(1);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);

  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");

  // Social Login Logic (Reused from LoginPage)
  const handleSocialLogin = async (provider) => {
    // 1. Kakao Real Login
    if (provider === "Kakao") {
      if (!window.Kakao || !window.Kakao.isInitialized()) {
        alert(
          "카카오 로그인을 위한 API 키 설정이 필요합니다. (.env 파일 확인)"
        );
        return;
      }
      window.Kakao.Auth.login({
        success: async (authObj) => {
          console.log("Kakao Signup Success:", authObj);
          try {
            await login("kakao", authObj.access_token);
            navigate(-1); // 가입/로그인 완료 후 복귀
          } catch (e) {
            console.error(e);
            alert("가입 처리 중 오류 발생: " + e.message);
          }
        },
        fail: (err) => {
          console.error("Kakao Login Fail:", err);
          alert("카카오 로그인 실패");
        },
      });
      return;
    }

    // 2. Naver Login
    if (provider === "Naver") {
      const naverBtn = document.getElementById("naverIdLogin")?.firstChild;
      if (naverBtn) {
        naverBtn.click();
      } else {
        alert("네이버 로그인 초기화에 실패했습니다.");
      }
      return;
    }

    // 3. Google Login
    if (provider === "Google") {
      if (!window.google || !window.google.accounts) {
        alert("구글 SDK가 로드되지 않았습니다.");
        return;
      }
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
        scope: "https://www.googleapis.com/auth/userinfo.profile",
        callback: async (response) => {
          if (response.access_token) {
            console.log("Google Signup Token:", response.access_token);
            try {
              await login("google", response.access_token);
              navigate(-1);
            } catch (e) {
              console.error("Google Login Fail:", e);
              alert("구글 로그인 실패");
            }
          }
        },
      });
      client.requestAccessToken();
      return;
    }
  };

  // Naver Init (for Signup Page as well)
  useEffect(() => {
    const naverClientId = import.meta.env.VITE_NAVER_CLIENT_ID;
    if (naverClientId && window.naver) {
      const naverLogin = new window.naver.LoginWithNaverId({
        clientId: naverClientId,
        callbackUrl: window.location.href,
        isPopup: false,
        loginButton: { color: "green", type: 3, height: 60 },
      });
      naverLogin.init();
      // Callback handling logic duplicates could be refactored into a hook
    }
  }, []);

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
      alert("이용약관 및 개인정보 처리방침에 동의해주세요.");
      return;
    }

    setLoading(true);

    try {
      // TODO: 실제 회원가입 API 호출
      console.log("Signup attempt:", { email, nickname });

      setTimeout(() => {
        alert("회원가입 기능은 준비 중입니다. 비회원으로 먼저 이용해보세요!");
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
        <button
          className="back-btn"
          onClick={() => (step === 1 ? navigate(-1) : setStep(1))}
        >
          <span className="material-symbols-rounded">arrow_back</span>
        </button>
        <h1>회원가입</h1>
        <div className="placeholder"></div>
      </header>

      {/* Step 1: Method Selection */}
      {step === 1 && (
        <div className="signup-content">
          <div className="logo-section">
            <img src={pigoutLogo} alt="PigOut" />
            <h2>PigOut에 오신 것을 환영합니다!</h2>
            <p>다양한 방식으로 간편하게 가입하세요.</p>
          </div>

          <div className="signup-methods">
            <button className="method-btn email" onClick={() => setStep(2)}>
              <span className="material-symbols-rounded">mail</span>
              이메일로 시작하기
            </button>

            <div className="divider">
              <span>또는 소셜 계정으로 시작하기</span>
            </div>

            <button
              className="method-btn kakao"
              onClick={() => handleSocialLogin("Kakao")}
            >
              <img src="/icons/kakao_icon.png" alt="" />
              카카오로 시작하기
            </button>
            <button
              className="method-btn naver"
              onClick={() => handleSocialLogin("Naver")}
            >
              <span>N</span>
              네이버로 시작하기
            </button>
            <button
              className="method-btn google"
              onClick={() => handleSocialLogin("Google")}
            >
              <img
                src="https://upload.wikimedia.org/wikipedia/commons/5/53/Google_%22G%22_Logo.svg"
                alt=""
              />
              구글로 시작하기
            </button>
          </div>

          <div className="login-link">
            이미 계정이 있으신가요? <Link to="/login">로그인</Link>
          </div>

          {/* Hidden Naver Button for SDK */}
          <div id="naverIdLogin" style={{ display: "none" }} />
        </div>
      )}

      {/* Step 2: Email Form */}
      {step === 2 && (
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
              <span>
                (필수){" "}
                <Link to="/terms" target="_blank">
                  서비스 이용약관
                </Link>{" "}
                및{" "}
                <Link to="/privacy" target="_blank">
                  개인정보 처리방침
                </Link>{" "}
                동의
              </span>
            </label>
          </div>

          <button type="submit" className="signup-btn" disabled={loading}>
            {loading ? "가입 중..." : "가입하기"}
          </button>
        </form>
      )}
    </div>
  );
};

export default SignupPage;
