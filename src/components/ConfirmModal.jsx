/**
 * ConfirmModal - 확인/취소 모달. 되돌릴 수 없는 동작에 사용한다.
 * 브라우저 기본 confirm 대체용. AppAlertModal(통지 전용)과 비주얼 스타일을 맞춘다.
 * MD3 토큰 + Tailwind만 사용 (SCSS 금지).
 *
 * 원래 `src/pages/admin/components/ConfirmModal.jsx` 에만 있던 것을 공용 위치로 옮겼다.
 * 어드민 4개 화면이 이미 쓰고 있어 prop 이름은 그대로 유지한다.
 *
 * Props:
 *  - open: boolean (false면 null 반환)
 *  - title?: string
 *  - message: string (줄바꿈 \n 지원)
 *  - confirmText?: string (기본 "확인")
 *  - cancelText?: string (기본 "취소")
 *  - onConfirm: () => void
 *  - onCancel: () => void (취소 버튼 / 배경 클릭)
 *  - danger?: boolean (확인 버튼을 위험 강조 색으로)
 *  - busy?: boolean (처리 중 — 버튼/배경 클릭 잠금)
 */

const ConfirmModal = ({
  open,
  title,
  message,
  confirmText = "확인",
  cancelText = "취소",
  onConfirm,
  onCancel,
  danger = false,
  busy = false,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-6">
      {/* 배경 오버레이 */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={busy ? undefined : onCancel}
      />

      {/* 모달 카드 */}
      <div className="relative w-full max-w-sm bg-surface-container-lowest rounded-[24px] shadow-2xl overflow-hidden flex flex-col items-center text-center p-8">
        {/* 텍스트 콘텐츠 */}
        <div className="space-y-3 mb-8">
          {title && (
            <h1 className="text-[20px] font-bold text-on-surface leading-tight">
              {title}
            </h1>
          )}
          <p className="text-[16px] text-on-surface-variant leading-relaxed whitespace-pre-line px-1">
            {message}
          </p>
        </div>

        {/* 버튼 */}
        <div className="flex w-full gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="h-[52px] flex-1 rounded-xl border border-outline bg-surface-container-low font-bold text-lg text-on-surface-variant transition-transform active:scale-[0.98] disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            autoFocus
            onClick={onConfirm}
            disabled={busy}
            className={[
              "h-[52px] flex-1 rounded-xl font-bold text-lg text-white shadow-md transition-transform active:scale-[0.98] disabled:opacity-50",
              danger ? "bg-error" : "bg-secondary",
            ].join(" ")}
          >
            {busy ? "처리 중..." : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmModal;
