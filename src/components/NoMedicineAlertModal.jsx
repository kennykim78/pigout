/**
 * NoMedicineAlertModal - 등록된 약 없음 경고 모달
 * Stitch 디자인 기반 Tailwind CSS 구현
 * 사용처: Main.jsx (음식 분석 시작 전 약 없음 안내)
 */

const NoMedicineAlertModal = ({ isOpen, onStartAnalysis, onRegisterMedicine }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-6">
      {/* 배경 오버레이 */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[4px]" />

      {/* 모달 카드 */}
      <div className="relative w-full max-w-sm bg-surface-container-lowest rounded-[16px] shadow-2xl overflow-hidden flex flex-col items-center p-8">
        {/* 아이콘 */}
        <div className="mb-6 flex justify-center items-center">
          <div className="text-6xl" aria-hidden="true">⚠️</div>
        </div>

        {/* 텍스트 콘텐츠 */}
        <div className="text-center mb-10">
          <h2 className="text-[24px] font-extrabold text-on-surface mb-3 tracking-tight leading-tight">
            등록된 약이 없습니다
          </h2>
          <p className="text-[16px] text-on-surface-variant font-medium leading-relaxed">
            약을 등록하면 더 정확한<br />분석이 가능해요
          </p>
        </div>

        {/* 액션 버튼들 */}
        <div className="w-full space-y-3">
          {/* 주요 액션 */}
          <button
            type="button"
            onClick={onRegisterMedicine}
            className="w-full h-[52px] bg-secondary text-white font-bold text-lg rounded-xl shadow-md active:scale-[0.98] transition-transform flex items-center justify-center"
          >
            약 등록하기
          </button>

          {/* 보조 액션 */}
          <button
            type="button"
            onClick={onStartAnalysis}
            className="w-full h-[52px] bg-surface-container-lowest text-on-surface-variant font-bold text-lg rounded-xl border border-outline-variant active:bg-surface-container transition-colors flex items-center justify-center"
          >
            이대로 분석
          </button>
        </div>
      </div>
    </div>
  );
};

export default NoMedicineAlertModal;
