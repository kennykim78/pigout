import { useState } from "react";
import { reportAnalysisContent } from "../services/api";

/**
 * ReportContentModal - AI 생성 분석 결과 신고 모달.
 *
 * Google Play 생성형 AI 정책은 이용자가 **앱 안에서** 부적절한 AI 생성 결과를
 * 신고할 수 있는 수단을 요구한다. 분석 결과 화면의 "결과 신고" 버튼이 이 모달을 연다.
 *
 * Props:
 *  - isOpen: boolean
 *  - targetType: "food" | "medicine"
 *  - targetId?: string  분석 ID 등 결과 식별자
 *  - contentSnapshot?: string  문제가 된 결과 텍스트(재현·확인용)
 *  - onClose: () => void
 */

const REASONS = [
  { value: "inaccurate", label: "내용이 사실과 다릅니다" },
  { value: "harmful", label: "건강에 위험할 수 있는 조언입니다" },
  { value: "offensive", label: "불쾌하거나 부적절한 표현입니다" },
  { value: "other", label: "기타" },
];

const ReportContentModal = ({
  isOpen,
  targetType,
  targetId,
  contentSnapshot,
  onClose,
}) => {
  const [reason, setReason] = useState("inaccurate");
  const [detail, setDetail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // null = 입력 중, "done" = 접수 완료, 그 외 문자열 = 오류 메시지
  const [result, setResult] = useState(null);

  if (!isOpen) return null;

  const handleClose = () => {
    if (submitting) return;
    setReason("inaccurate");
    setDetail("");
    setResult(null);
    onClose();
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setResult(null);
    try {
      await reportAnalysisContent({
        targetType,
        targetId,
        reason,
        detail: detail.trim() || undefined,
        contentSnapshot,
      });
      setResult("done");
    } catch (e) {
      console.error("[ReportContent] 신고 실패:", e);
      setResult(
        "신고 접수에 실패했습니다. 잠시 후 다시 시도하거나 kenny@wemeet.co.kr 로 알려주세요.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-6">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={handleClose}
      />

      <div className="relative w-full max-w-sm bg-surface-container-lowest rounded-[24px] shadow-2xl overflow-hidden flex flex-col p-7">
        {result === "done" ? (
          <div className="flex flex-col items-center text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-tertiary-fixed">
              <span
                className="material-symbols-outlined text-[30px] text-on-tertiary-fixed"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                check_circle
              </span>
            </div>
            <h1 className="mb-2 text-[20px] font-bold text-on-surface">
              신고가 접수되었습니다
            </h1>
            <p className="mb-7 text-[15px] leading-relaxed text-on-surface-variant">
              보내주신 내용은 확인 후 분석 품질 개선에 반영됩니다.
              감사합니다.
            </p>
            <button
              onClick={handleClose}
              className="h-[52px] w-full rounded-xl bg-secondary text-lg font-bold text-on-secondary shadow-md transition-transform active:scale-[0.98]"
            >
              닫기
            </button>
          </div>
        ) : (
          <>
            <h1 className="mb-2 text-[20px] font-bold text-on-surface">
              분석 결과 신고
            </h1>
            <p className="mb-5 text-[14px] leading-relaxed text-on-surface-variant">
              AI가 생성한 이 결과에 문제가 있다면 알려주세요.
            </p>

            <div className="mb-4 flex flex-col gap-1">
              {REASONS.map((r) => (
                <label
                  key={r.value}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-3 text-[15px] transition-colors ${
                    reason === r.value
                      ? "bg-secondary-fixed text-on-surface font-semibold"
                      : "text-on-surface-variant hover:bg-surface-container"
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={r.value}
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                    className="accent-secondary"
                  />
                  <span>{r.label}</span>
                </label>
              ))}
            </div>

            <textarea
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="자세한 내용 (선택)"
              className="mb-2 w-full resize-none rounded-xl border border-outline-variant bg-surface px-4 py-3 text-[15px] text-on-surface outline-none focus:border-secondary"
            />

            {result && (
              <p className="mb-3 text-[13px] leading-relaxed text-error">
                {result}
              </p>
            )}

            <div className="mt-3 flex flex-col gap-2">
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="h-[52px] w-full rounded-xl bg-secondary text-lg font-bold text-on-secondary shadow-md transition-transform active:scale-[0.98] disabled:opacity-50"
              >
                {submitting ? "접수 중..." : "신고하기"}
              </button>
              <button
                onClick={handleClose}
                disabled={submitting}
                className="h-[48px] w-full rounded-xl text-[16px] font-semibold text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-50"
              >
                취소
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default ReportContentModal;
