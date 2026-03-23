/**
 * MedicineRegistrationModal - 약 등록 확인 모달
 * Stitch Modal2 디자인 기반 Tailwind CSS 구현
 * 사용처: MedicineConfirm.jsx, MedicineQuickResult.jsx (약 목록 복용약 등록 확인)
 * 
 * Props:
 *   isOpen: boolean
 *   medicines: string[]  - 등록할 약 이름 목록  
 *   onConfirm: () => void
 *   onCancel: () => void
 */

const MedicineRegistrationModal = ({ isOpen, medicines = [], onConfirm, onCancel }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center px-6">
      {/* 배경 오버레이 */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
        onClick={onCancel}
      />

      {/* 모달 카드 */}
      <div className="relative w-full max-w-sm bg-surface-container-lowest rounded-[24px] shadow-2xl flex flex-col overflow-hidden">
        {/* 모달 헤더 */}
        <div className="px-8 pt-10 pb-6">
          <h2 className="font-headline font-bold text-[24px] leading-tight text-on-surface text-center">
            내 복용약에 등록할까요?
          </h2>
        </div>

        {/* 약 목록 */}
        <div className="px-8 flex flex-col gap-2 max-h-[280px] overflow-y-auto">
          {medicines.length > 0 ? (
            medicines.map((medicine, index) => (
              <div key={index}>
                <div className="flex items-center justify-between py-4">
                  <span className="text-[18px] font-medium text-on-surface">{medicine}</span>
                  <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center shrink-0">
                    <span
                      className="material-symbols-outlined text-white text-[22px]"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      check
                    </span>
                  </div>
                </div>
                {index < medicines.length - 1 && (
                  <div className="h-[1px] w-full bg-surface-variant/30" />
                )}
              </div>
            ))
          ) : (
            <p className="text-center text-on-surface-variant py-8">등록할 약이 없습니다</p>
          )}
        </div>

        {/* 버튼 footer */}
        <div className="p-8 mt-4 flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 h-[52px] bg-surface-container-lowest border-2 border-surface-variant rounded-xl text-on-surface-variant font-bold text-[16px] active:scale-95 transition-transform"
          >
            취소
          </button>
          <button
            onClick={onConfirm}
            className="flex-[1.5] h-[52px] bg-secondary text-white rounded-xl font-bold text-[16px] shadow-lg shadow-secondary/20 active:scale-95 transition-transform flex items-center justify-center"
          >
            등록하기
          </button>
        </div>
      </div>
    </div>
  );
};

export default MedicineRegistrationModal;
