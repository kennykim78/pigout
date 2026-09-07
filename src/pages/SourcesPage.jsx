import { useNavigate } from "react-router-dom";

/**
 * 정보 출처 및 고지.
 *
 * Google Play "혼동을 야기하는 주장" 정책은 정부 정보를 제공하는 앱에 대해
 *   (1) 원본 출처로 연결되는 유효한 링크
 *   (2) 정부 기관을 대표하지 않는다는 명확한 면책
 * 을 요구한다. 스토어 설명뿐 아니라 앱 안에서도 쉽게 확인할 수 있어야
 * 같은 지적이 반복되지 않는다. 링크는 실제로 접속되는 것만 넣을 것.
 */

const SOURCES = [
  {
    name: "식품의약품안전처",
    desc: "의약품·식품 안전 정보를 관장하는 정부 기관",
    url: "https://www.mfds.go.kr",
  },
  {
    name: "의약품안전나라",
    desc: "e약은요, 의약품 허가정보, 낱알 식별 정보 (식품의약품안전처)",
    url: "https://nedrug.mfds.go.kr",
  },
  {
    name: "식품안전나라",
    desc: "식품 및 건강기능식품 정보 (식품의약품안전처)",
    url: "https://www.foodsafetykorea.go.kr",
  },
  {
    name: "식품영양성분 데이터베이스",
    desc: "식품별 영양 성분 정보 (식품의약품안전처)",
    url: "https://various.foodsafetykorea.go.kr/nutrient",
  },
  {
    name: "건강보험심사평가원",
    desc: "질병 정보",
    url: "https://www.hira.or.kr",
  },
  {
    name: "농촌진흥청",
    desc: "조리식품 레시피 데이터베이스",
    url: "https://www.rda.go.kr",
  },
  {
    name: "공공데이터포털",
    desc: "위 자료가 개방된 정부 통합 플랫폼",
    url: "https://www.data.go.kr",
  },
];

const SourcesPage = () => {
  const navigate = useNavigate();

  return (
    <div className="w-full min-h-screen bg-white flex flex-col">
      <header className="h-[60px] flex items-center justify-between px-4 border-b border-gray-100 bg-white sticky top-0 z-10">
        <button
          className="w-10 h-10 bg-transparent border-none flex items-center justify-center cursor-pointer text-gray-800"
          onClick={() => navigate(-1)}
        >
          <span className="material-symbols-rounded">arrow_back</span>
        </button>
        <h1 className="text-[18px] font-bold text-gray-800 m-0">정보 출처 및 고지</h1>
        <div className="w-10"></div>
      </header>

      <div className="flex-1 p-6 overflow-y-auto max-w-[600px] mx-auto w-full">
        {/* 정부 무관 고지 — 가장 먼저 보이도록 최상단에 둔다 */}
        <section className="mb-8 p-4 rounded-xl border border-outline-variant/40 bg-surface-container">
          <h2 className="text-[15px] font-bold text-on-surface m-0 mb-2">
            정부 기관과의 관계
          </h2>
          <p className="text-[13px] leading-[1.7] text-on-surface-variant m-0">
            메디잇(MediEat)은 gluo(글루오)가 개발·운영하는 민간 앱입니다.{" "}
            <strong className="text-on-surface">
              정부 기관이 아니며, 어떠한 정부 기관도 대표하지 않습니다.
            </strong>{" "}
            정부 기관과 제휴하거나 정부로부터 인증·승인·위탁을 받은 바 없고,
            정부 서비스를 제공하거나 대행하지 않습니다.
          </p>
          <p className="text-[13px] leading-[1.7] text-on-surface-variant m-0 mt-3">
            이 앱은 공공기관이 국민에게 개방한 데이터를 참고해 정보를 재구성할
            뿐이며, 공식 견해나 공식 발표가 아닙니다.
          </p>
        </section>

        {/* 원본 출처 링크 */}
        <section className="mb-8">
          <h2 className="text-[15px] font-bold text-on-surface m-0 mb-1">
            참고하는 공공데이터의 원본 출처
          </h2>
          <p className="text-[13px] leading-[1.6] text-on-surface-variant m-0 mb-4">
            정확하고 최신인 원본 정보는 각 기관의 공식 사이트에서 직접 확인하시기
            바랍니다.
          </p>

          <ul className="list-none p-0 m-0 flex flex-col gap-2">
            {SOURCES.map((s) => (
              <li key={s.url}>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block p-3 rounded-xl border border-outline-variant/40 no-underline active:scale-[0.99] transition-transform"
                >
                  <span className="block text-[14px] font-bold text-on-surface">
                    {s.name}
                  </span>
                  <span className="block text-[12px] text-on-surface-variant mt-0.5">
                    {s.desc}
                  </span>
                  <span className="block text-[12px] text-secondary mt-1 break-all">
                    {s.url}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        {/* AI 생성물 고지 */}
        <section className="mb-8">
          <h2 className="text-[15px] font-bold text-on-surface m-0 mb-2">
            분석 결과에 대하여
          </h2>
          <p className="text-[13px] leading-[1.7] text-on-surface-variant m-0">
            이 앱의 분석 결과는 위 공공데이터를 참고해 인공지능(AI)이 생성한
            참고용 정보입니다. 의학적 진단·처방·치료를 대체하지 않으며 내용의
            정확성을 보장하지 않습니다. 실제와 다른 내용이 포함될 수 있으니,
            결과 화면의 신고 기능으로 알려 주시면 확인하겠습니다. 복약과 식이에
            관한 결정은 반드시 의사·약사 등 의료 전문가와 상의하시기 바랍니다.
          </p>
        </section>

        <p className="text-[12px] text-on-surface-variant/70 m-0">
          문의: kenny@wemeet.co.kr
        </p>
        <div className="h-10"></div>
      </div>
    </div>
  );
};

export default SourcesPage;
