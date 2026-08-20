/**
 * AppAlertModal - 범용 메시지 통지 모달
 * raw browser 브라우저 alert 대체용. MD3 토큰 + Tailwind만 사용 (SCSS 금지).
 * MedicineAlertModal의 비주얼 스타일을 따른다.
 *
 * Props:
 *  - isOpen: boolean (false면 null 반환)
 *  - title?: string (선택)
 *  - message: string (줄바꿈 \n 지원, whitespace-pre-line)
 *  - onClose: () => void (확인 버튼 / 배경 클릭)
 */

const AppAlertModal = ({ isOpen, message, title, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-6">
      {/* 배경 오버레이 */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={onClose}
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

        {/* 확인 버튼 */}
        <button
          autoFocus
          onClick={onClose}
          className="w-full h-[52px] bg-secondary text-white font-bold text-lg rounded-xl shadow-md active:scale-[0.98] transition-transform"
        >
          확인
        </button>
      </div>
    </div>
  );
};

export default AppAlertModal;
