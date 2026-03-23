/**
 * ShareModal - 공유하기 모달
 * Stitch Modal3 디자인 기반 Tailwind CSS 구현
 * 사용처: FoodQuickResult.jsx, MedicineQuickResult.jsx, FoodDetailResult.jsx 등
 * 
 * Props:
 *   isOpen: boolean
 *   previewImageUrl?: string  - 공유 이미지 미리보기 URL (optional)
 *   onShareKakao?: () => void
 *   onShareOther?: () => void
 *   onSaveImage?: () => void
 *   onClose: () => void
 */

const ShareModal = ({
  isOpen,
  previewImageUrl,
  onShareKakao,
  onShareOther,
  onSaveImage,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center px-6">
      {/* 배경 오버레이 */}
      <div
        className="absolute inset-0 bg-on-surface/40 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* 모달 카드 */}
      <div className="relative w-full max-w-[360px] bg-surface-container-lowest rounded-[32px] overflow-hidden shadow-2xl flex flex-col items-center p-8">
        <h2 className="text-[24px] font-bold text-on-surface mb-6">공유하기</h2>

        {/* 결과 미리보기 썸네일 */}
        <div className="w-full aspect-square max-w-[160px] bg-surface-container-high rounded-[24px] overflow-hidden mb-8 shadow-sm border-4 border-surface-container flex items-center justify-center">
          {previewImageUrl ? (
            <img
              src={previewImageUrl}
              alt="결과 미리보기"
              className="w-full h-full object-cover"
            />
          ) : (
            <span
              className="material-symbols-outlined text-secondary text-[64px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              health_metrics
            </span>
          )}
        </div>

        {/* 액션 버튼 스택 */}
        <div className="w-full space-y-3">
          {/* 카카오톡 공유 */}
          {onShareKakao && (
            <button
              onClick={onShareKakao}
              className="w-full h-[56px] rounded-xl flex items-center justify-center gap-3 active:scale-95 transition-transform duration-100 font-bold text-[18px]"
              style={{ backgroundColor: "#FEE500", color: "#1C1B1B" }}
            >
              <span
                className="material-symbols-outlined text-[24px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                chat_bubble
              </span>
              카카오톡으로 공유
            </button>
          )}

          {/* 다른 앱으로 공유 */}
          {onShareOther && (
            <button
              onClick={onShareOther}
              className="w-full h-[56px] bg-surface-container-lowest border-2 border-secondary rounded-xl flex items-center justify-center gap-3 active:scale-95 transition-transform duration-100"
            >
              <span className="material-symbols-outlined text-secondary text-[24px]">share</span>
              <span className="text-secondary font-bold text-[18px]">다른 앱으로 공유</span>
            </button>
          )}

          {/* 이미지 저장 */}
          {onSaveImage && (
            <button
              onClick={onSaveImage}
              className="w-full h-[56px] bg-surface-container-lowest border-2 border-secondary rounded-xl flex items-center justify-center gap-3 active:scale-95 transition-transform duration-100"
            >
              <span className="text-[20px]">📥</span>
              <span className="text-secondary font-bold text-[18px]">이미지 저장</span>
            </button>
          )}
        </div>

        {/* 취소 버튼 */}
        <button
          onClick={onClose}
          className="mt-6 text-on-surface-variant text-[18px] font-medium hover:text-on-surface transition-colors active:scale-90"
        >
          취소
        </button>
      </div>
    </div>
  );
};

export default ShareModal;
