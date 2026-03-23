/**
 * MedicineAlertModal - 복용약 등록 안내 모달
 * Stitch 디자인 기반 Tailwind CSS 구현
 * 사용처: SelectOption.jsx (온보딩 완료 후 약 등록 유도)
 */

const MedicineAlertModal = ({ isOpen, onYes, onNo }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-6">
      {/* 배경 오버레이 */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={onNo}
      />

      {/* 모달 카드 */}
      <div className="relative w-full max-w-sm bg-surface-container-lowest rounded-[24px] shadow-2xl overflow-hidden flex flex-col items-center text-center p-8">
        {/* 아이콘 */}
        <div className="mb-6 flex items-center justify-center w-16 h-16 bg-secondary-fixed rounded-full">
          <span className="text-4xl" role="img" aria-label="약 아이콘">💊</span>
        </div>

        {/* 텍스트 콘텐츠 */}
        <div className="space-y-3 mb-8">
          <h1 className="text-[24px] font-bold text-on-surface leading-tight">
            복용 중인 약이 있으신가요?
          </h1>
          <p className="text-[16px] text-on-surface-variant leading-relaxed px-2">
            약을 등록하면 음식과의<br />상호작용을 분석해드려요
          </p>
        </div>

        {/* 버튼 그룹 */}
        <div className="w-full flex flex-col gap-3">
          {/* 주요 액션: 등록 */}
          <button
            onClick={onYes}
            className="w-full h-[52px] bg-secondary text-white font-bold text-lg rounded-xl shadow-md active:scale-[0.98] transition-transform"
          >
            네, 등록할게요
          </button>

          {/* 보조 액션: 나중에 */}
          <button
            onClick={onNo}
            className="w-full h-[52px] bg-surface-container-lowest text-on-surface-variant font-semibold text-lg border-2 border-outline-variant rounded-xl hover:bg-surface-container active:scale-[0.98] transition-all"
          >
            아니요, 나중에
          </button>
        </div>
      </div>
    </div>
  );
};

export default MedicineAlertModal;
