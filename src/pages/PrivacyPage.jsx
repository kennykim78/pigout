import { useNavigate } from "react-router-dom";
import "./TermsPage.scss"; // Reuse same styles

const PrivacyPage = () => {
  const navigate = useNavigate();

  return (
    <div className="terms-page">
      <header className="terms-header">
        <button className="back-btn" onClick={() => navigate(-1)}>
          <span className="material-symbols-rounded">arrow_back</span>
        </button>
        <h1>개인정보 처리방침</h1>
        <div className="placeholder"></div>
      </header>
      <div className="terms-content">
        <p>
          PigOut(이하 "회사")은 고객님의 개인정보를 중요시하며, "정보통신망
          이용촉진 및 정보보호 등에 관한 법률"을 준수하고 있습니다.
        </p>
        <p>
          1. 수집하는 개인정보 항목
          <br />
          회사는 회원가입, 상담, 서비스 신청 등을 위해 아래와 같은 개인정보를
          수집하고 있습니다.
          <br />- 수집항목 : 이메일, 비밀번호, 닉네임, 서비스 이용기록, 접속
          로그, 쿠키, 접속 IP 정보, 기기정보
          <br />- 개인정보 수집방법 : 홈페이지(회원가입), 생성정보 수집 툴을
          통한 수집
        </p>
        <p>
          2. 개인정보의 수집 및 이용목적
          <br />
          회사는 수집한 개인정보를 다음의 목적을 위해 활용합니다.
          <br />- 서비스 제공에 관한 계약 이행 및 서비스 제공에 따른 요금정산
          <br />- 회원 관리 : 회원제 서비스 이용에 따른 본인확인, 개인식별,
          불량회원의 부정 이용 방지와 비인가 사용 방지
        </p>
        <p>
          3. 개인정보의 보유 및 이용기간
          <br />
          회사는 개인정보 수집 및 이용목적이 달성된 후에는 예외 없이 해당 정보를
          파기합니다. 단, 관계법령의 규정에 의하여 보존할 필요가 있는 경우
          회사는 아래와 같이 관계법령에서 정한 일정한 기간 동안 회원정보를
          보관합니다.
        </p>
        <div className="spacer"></div>
      </div>
    </div>
  );
};

export default PrivacyPage;
