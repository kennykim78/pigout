import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
// import { loginEmail } from "../services/authService"; // 추후 구현
import "./LoginPage.scss";
import pigoutLogo from "../assets/images/pigout_logo.svg";

const LoginPage = () => {
  const navigate = useNavigate();
  const { login } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    // 1. Kakao Init
    const kakaoKey = import.meta.env.VITE_KAKAO_JAVASCRIPT_KEY;
    if (kakaoKey && window.Kakao && !window.Kakao.isInitialized()) {
      window.Kakao.init(kakaoKey);
      console.log("Kakao SDK Initialized");
    }

    // 2. Naver Init
    const naverClientId = import.meta.env.VITE_NAVER_CLIENT_ID;
    if (naverClientId && window.naver) {
      const naverLogin = new window.naver.LoginWithNaverId({
        clientId: naverClientId,
        callbackUrl: window.location.href,
        isPopup: false,
        loginButton: { color: "green", type: 3, height: 60 },
      });
      naverLogin.init();

      // 네이버 로그인 콜백 처리
      naverLogin.getLoginStatus(async function (status) {
        if (status) {
          const token = naverLogin.accessToken.accessToken;
          if (token) {
            console.log("Naver Login Token:", token);
            try {
              await login("naver", token);
              navigate(-1);
            } catch (e) {
              console.error("Naver Login Process Error:", e);
            }
          }
        }
      });
    }
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email || !password) return;

    setIsLoading(true);
    try {
      // TODO: 실제 로그인 로직 구현
      // const user = await loginEmail(email, password);
      // login(user);
      // navigate(-1); // 이전 페이지로 복귀
      console.log("Login attempt:", email);
      setTimeout(() => {
        alert("로그인 기능은 아직 준비 중입니다. 비회원으로 이용해주세요.");
        setIsLoading(false);
      }, 1000);
    } catch (error) {
      console.error("Login failed:", error);
      alert("로그인에 실패했습니다.");
      setIsLoading(false);
    }
  };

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
          console.log("Kakao Login Success:", authObj);
          try {
            await login("kakao", authObj.access_token);
            navigate(-1);
          } catch (e) {
            console.error(e);
            alert("로그인 처리 중 오류 발생: " + e.message);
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
            console.log("Google Login Token:", response.access_token);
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

    // Fallback Mock Logic
    alert(`${provider} 로그인은 현재 설정되지 않았습니다.`);
  };

  return (
    <div className="login-page">
      <header className="login-header">
        <button className="back-btn" onClick={() => navigate(-1)}>
          <span className="material-symbols-rounded">arrow_back</span>
        </button>
      </header>

      <div className="login-content">
        <div className="logo-section">
          <img src={pigoutLogo} alt="PigOut" />
          <h1>로그인</h1>
        </div>

        <form className="login-form" onSubmit={handleLogin}>
          <div className="input-group">
            <input
              type="email"
              placeholder="이메일"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="input-group">
            <input
              type="password"
              placeholder="비밀번호"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="login-btn" disabled={isLoading}>
            {isLoading ? "로그인 중..." : "로그인"}
          </button>
        </form>

        <div className="social-login-section">
          {/* 네이버용 숨겨진 버튼 */}
          <div id="naverIdLogin" style={{ display: "none" }} />

          <div className="divider">
            <span>또는 SNS로 시작하기</span>
          </div>
          <div className="social-buttons">
            <button
              className="social-btn kakao"
              onClick={() => handleSocialLogin("Kakao")}
              aria-label="카카오 로그인"
            >
              <img
                src="/icons/kakao_icon.png"
                alt=""
                onError={(e) => (e.target.style.display = "none")}
              />
              <span>K</span>
            </button>
            <button
              className="social-btn naver"
              onClick={() => handleSocialLogin("Naver")}
              aria-label="네이버 로그인"
            >
              <span>N</span>
            </button>
            <button
              className="social-btn google"
              onClick={() => handleSocialLogin("Google")}
              aria-label="구글 로그인"
            >
              <span>G</span>
            </button>
          </div>
        </div>

        <div className="links-section">
          <Link to="/signup" className="link">
            회원가입
          </Link>
          <span className="separator">|</span>
          <Link to="/find-password" className="link">
            비밀번호 찾기
          </Link>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
