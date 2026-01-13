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
  const [keepLoggedIn, setKeepLoggedIn] = useState(false);
  const [lastProvider, setLastProvider] = useState(null);

  useEffect(() => {
    // Check for last login provider
    const storedProvider = localStorage.getItem("last_login_provider");
    if (storedProvider) {
      setLastProvider(storedProvider);
    }
  }, []);

  useEffect(() => {
    // 1. Kakao Init
    const kakaoKey = import.meta.env.VITE_KAKAO_JAVASCRIPT_KEY;
    if (kakaoKey && window.Kakao && !window.Kakao.isInitialized()) {
      window.Kakao.init(kakaoKey);
      console.log("Kakao SDK Initialized");
    }

    // 2. Naver Init
    const naverClientId = import.meta.env.VITE_NAVER_CLIENT_ID;
    try {
      if (naverClientId && window.naver && window.naver.LoginWithNaverId) {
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
              // Check temp flag
              const keepLoggedIn =
                localStorage.getItem("temp_keep_logged_in") === "true";
              localStorage.removeItem("temp_keep_logged_in"); // Clear flag

              try {
                await login("naver", token, keepLoggedIn);
                navigate(-1);
              } catch (e) {
                console.error("Naver Login Process Error:", e);
                localStorage.removeItem("temp_keep_logged_in"); // Clean up on error too
              }
            }
          }
        });
      }
    } catch (e) {
      console.error("Naver SDK Init Failed:", e);
    }
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email || !password) return;

    setIsLoading(true);
    try {
      // TODO: 실제 로그인 로직 구현
      // const user = await loginEmail(email, password, keepLoggedIn);
      // login(user, keepLoggedIn);
      // navigate(-1); // 이전 페이지로 복귀
      console.log("Login attempt:", email, "Keep:", keepLoggedIn);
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
            await login("kakao", authObj.access_token, keepLoggedIn);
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
        // 네이버는 팝업 방식이 아니면 상태 전달이 까다로울 수 있음.
        // 여기서는 AuthStore에서 처리하도록 가정하거나, callback url param으로 전달해야 함.
        // 현재는 AuthStore login 호출 시점에는 이미 리다이렉트가 끝난 상태라
        // callback 페이지에서 처리해야 정확하지만,
        // SPA 구조상 callback 처리를 useEffect에서 하므로
        // useEffect 내의 login 로직도 수정이 필요할 수 있음.
        // 우선순위: 버튼 클릭 -> 리다이렉트 -> 돌아옴 -> useEffect 실행
        // 따라서 state 저장을 위해 localStorage 임시 저장이 필요할 수 있음.

        if (keepLoggedIn) {
          localStorage.setItem("temp_keep_logged_in", "true");
        }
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
              await login("google", response.access_token, keepLoggedIn);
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

          <div className="form-options">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={keepLoggedIn}
                onChange={(e) => setKeepLoggedIn(e.target.checked)}
              />
              <span className="checkmark"></span>
              <span>로그인 상태 유지</span>
            </label>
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
              {lastProvider === "kakao" && (
                <span className="recent-badge">최근 사용</span>
              )}
            </button>
            <button
              className="social-btn naver"
              onClick={() => handleSocialLogin("Naver")}
              aria-label="네이버 로그인"
            >
              <span>N</span>
              {lastProvider === "naver" && (
                <span className="recent-badge">최근 사용</span>
              )}
            </button>
            <button
              className="social-btn google"
              onClick={() => handleSocialLogin("Google")}
              aria-label="구글 로그인"
            >
              <span>G</span>
              {lastProvider === "google" && (
                <span className="recent-badge">최근 사용</span>
              )}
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
