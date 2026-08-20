/**
 * 수동(passive) 결과 placeholder.
 * 네이티브에서만 노출되며, 분석 페이로드는 도착했지만 자동 재생된 보상형 전면 광고
 * 플로우가 아직 끝나지 않은 짧은 구간을 채운다. 순수 안내용 — CTA 없음.
 *
 * 광고 포맷은 **보상형 전면(Rewarded Interstitial)** 이다. 일반 보상형(Rewarded)과 달리
 * 이 포맷은 "앱의 자연스러운 전환 구간에 자동 표시"되도록 설계됐고 사용자 옵트인을
 * 요구하지 않는다. 대신 보상을 안내하고 거부할 수 있는 인트로 화면을 Google Mobile Ads
 * SDK가 자동으로 띄운다 — 그게 정책이 요구하는 옵트아웃 수단이다.
 * 따라서 여기에 별도 CTA를 두지 않는 것이 이 포맷의 의도된 사용법이다.
 *
 * 웹/PWA에서는 페이지가 이 컴포넌트를 렌더하지 않고 즉시 결과를 보여준다
 * (처음부터 unlocked).
 *
 * @param {object} props
 * @param {string} [props.className]
 */
const ResultGate = ({ className = "" }) => {
  return (
    <div
      className={`my-6 mx-auto max-w-md flex flex-col items-center rounded-3xl border border-outline-variant/30 bg-surface px-5 py-8 text-center shadow-sm${
        className ? ` ${className}` : ""
      }`}
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-secondary-fixed">
        <span
          className="material-symbols-outlined text-secondary text-[30px]"
          style={{ fontVariationSettings: "'FILL' 1" }}
        >
          hourglass_top
        </span>
      </div>
      <h2 className="mb-2 text-[18px] font-extrabold tracking-tight text-on-surface font-headline">
        상세 분석 준비 중
      </h2>
      <p className="max-w-[260px] text-[13px] leading-relaxed text-on-surface-variant">
        광고가 끝나면 전체 상세 분석이 표시됩니다.
      </p>
    </div>
  );
};

export default ResultGate;
