import { useState } from "react";
import ReportContentModal from "./ReportContentModal";

/**
 * ReportContentButton - 분석 결과 화면의 "결과 신고" 링크 + 모달을 한 덩어리로 묶은 것.
 *
 * Google Play 생성형 AI 정책이 요구하는 인앱 신고 수단이라 AI 결과를 보여주는
 * 모든 화면에 있어야 한다. 페이지마다 모달 상태를 따로 들고 다니지 않도록
 * 여기서 자체적으로 관리한다 — 각 페이지는 이 컴포넌트 한 줄만 렌더하면 된다.
 *
 * @param {object} props
 * @param {"food"|"medicine"} props.targetType
 * @param {string} [props.targetId] 분석 ID 등 결과 식별자
 * @param {string} [props.contentSnapshot] 문제가 된 결과 텍스트(재현·확인용)
 * @param {string} [props.className]
 */
const ReportContentButton = ({
  targetType,
  targetId,
  contentSnapshot,
  className = "",
}) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1 text-[12px] font-medium text-on-surface-variant underline underline-offset-2 transition-colors hover:text-on-surface${
          className ? ` ${className}` : ""
        }`}
      >
        <span className="material-symbols-outlined text-[14px]">flag</span>
        <span>결과 신고</span>
      </button>

      <ReportContentModal
        isOpen={open}
        targetType={targetType}
        targetId={targetId}
        contentSnapshot={contentSnapshot}
        onClose={() => setOpen(false)}
      />
    </>
  );
};

export default ReportContentButton;
