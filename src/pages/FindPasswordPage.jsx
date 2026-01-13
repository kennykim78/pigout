import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./FindPasswordPage.scss";

const FindPasswordPage = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSent, setIsSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email) return;

    setIsLoading(true);

    try {
      // TODO: 실제 비밀번호 재설정 API 호출
      console.log("Password reset requested for:", email);

      // Mock API call
      await new Promise((resolve) => setTimeout(resolve, 1500));

      setIsSent(true);
      setIsLoading(false);
    } catch (error) {
      console.error("Password reset failed:", error);
      alert("요청 처리 중 오류가 발생했습니다.");
      setIsLoading(false);
    }
  };

  return (
    <div className="find-password-page">
      <header className="page-header">
        <button className="back-btn" onClick={() => navigate(-1)}>
          <span className="material-symbols-rounded">arrow_back</span>
        </button>
        <h1>비밀번호 찾기</h1>
        <div className="placeholder"></div>
      </header>

      <div className="content">
        {!isSent ? (
          <>
            <div className="description">
              <h2>비밀번호를 잊으셨나요?</h2>
              <p>
                가입하신 이메일 주소를 입력해 주세요.
                <br />
                비밀번호 재설정 링크를 보내드립니다.
              </p>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <input
                  type="email"
                  placeholder="example@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className="submit-btn" disabled={isLoading}>
                {isLoading ? "전송 중..." : "이메일 전송"}
              </button>
            </form>
          </>
        ) : (
          <div className="success-message">
            <span className="material-symbols-rounded icon">
              mark_email_read
            </span>
            <h2>이메일 전송 완료</h2>
            <p>
              <strong>{email}</strong>(으)로
              <br />
              비밀번호 재설정 링크가 발송되었습니다.
              <br />
              메일함을 확인해 주세요.
            </p>
            <button className="submit-btn" onClick={() => navigate("/login")}>
              로그인으로 돌아가기
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default FindPasswordPage;
