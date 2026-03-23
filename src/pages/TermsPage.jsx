import { useNavigate } from "react-router-dom";
const TermsPage = () => {
  const navigate = useNavigate();

  return (
    <div className="w-full min-h-screen bg-white flex flex-col">
      <header className="h-[60px] flex items-center justify-between px-4 border-b border-gray-100 bg-white sticky top-0 z-10">
        <button className="w-10 h-10 bg-transparent border-none flex items-center justify-center cursor-pointer text-gray-800" onClick={() => navigate(-1)}>
          <span className="material-symbols-rounded">arrow_back</span>
        </button>
        <h1 className="text-[18px] font-bold text-gray-800 m-0">서비스 이용약관</h1>
        <div className="w-10"></div>
      </header>
      <div className="flex-1 p-6 overflow-y-auto text-[14px] leading-[1.6] text-gray-600 max-w-[600px] mx-auto w-full [&>p]:mb-6">
        <p>
          제1조 (목적)
          <br />본 약관은 PigOut(이하 "회사")이 제공하는 제반 서비스의 이용과
          관련하여 회사와 회원 간의 권리, 의무 및 책임사항, 기타 필요한 사항을
          규정함을 목적으로 합니다.
        </p>
        <p>
          제2조 (정의)
          <br />이 약관에서 사용하는 용어의 정의는 다음과 같습니다.
          <br />① "서비스"라 함은 구현되는 단말기(PC, 휴대형단말기 등의 각종
          유무선 장치를 포함)와 상관없이 회원이 이용할 수 있는 PigOut 관련 제반
          서비스를 의미합니다.
          <br />② "회원"이라 함은 회사의 서비스에 접속하여 이 약관에 따라 회사와
          이용계약을 체결하고 회사가 제공하는 서비스를 이용하는 고객을 말합니다.
        </p>
        <p>
          제3조 (약관의 게시와 개정)
          <br />① 회사는 이 약관의 내용을 회원이 쉽게 알 수 있도록 서비스 초기
          화면에 게시합니다.
          <br />② 회사는 "약관의 규제에 관한 법률", "정보통신망 이용촉진 및
          정보보호 등에 관한 법률" 등 관련법을 위배하지 않는 범위에서 이 약관을
          개정할 수 있습니다.
        </p>
        <p>
          제4조 (회원가입)
          <br />① 이용자는 회사가 정한 가입 양식에 따라 회원정보를 기입한 후 이
          약관에 동의한다는 의사표시를 함으로서 회원가입을 신청합니다.
          <br />② 회사는 제1항과 같이 회원으로 가입할 것을 신청한 이용자 중 다음
          각 호에 해당하지 않는 한 회원으로 등록합니다.
          <br />
          1. 가입신청자가 이 약관 이전에 회원자격을 상실한 적이 있는 경우
          <br />
          2. 등록 내용에 허위, 기재누락, 오기가 있는 경우
        </p>
        <div className="h-10"></div>
      </div>
    </div>
  );
};

export default TermsPage;
