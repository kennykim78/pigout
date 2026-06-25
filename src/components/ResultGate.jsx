/**
 * 수동(passive) 결과 placeholder.
 * 네이티브에서만 노출되며, 분석 페이로드는 도착했지만 자동 재생된 보상형 광고
 * 플로우가 아직 끝나지 않은 짧은 구간을 채운다. 순수 안내용 — CTA 없음.
 * 보상형 광고는 분석 시작 시 페이지가 자동 트리거하므로(로딩과 병렬), 네이티브
 * 전면 광고가 보통 이 화면을 덮는다.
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
