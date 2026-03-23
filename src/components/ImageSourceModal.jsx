/**
 * ImageSourceModal - 이미지 소스 선택 바텀시트
 * Stitch 디자인 기반 Tailwind CSS 구현
 */

const ImageSourceModal = ({ isOpen, onClose, onSelectCamera, onSelectGallery }) => {
  if (!isOpen) return null;

  return (
    <>
      {/* 오버레이 배경 */}
      <div
        className="fixed inset-0 bg-on-surface/50 backdrop-blur-[2px] z-[100]"
        onClick={onClose}
      />

      {/* 바텀시트 */}
      <div className="fixed bottom-0 left-0 right-0 z-[101] max-w-md mx-auto">
        <div className="bg-surface-container-lowest rounded-t-[2.5rem] p-8 pb-12 shadow-[0_-8px_40px_rgba(0,0,0,0.12)] space-y-4">
          {/* 드래그 핸들 */}
          <div className="w-12 h-1.5 bg-surface-container-highest rounded-full mx-auto mb-8" />

          {/* 버튼 목록 */}
          <div className="flex flex-col gap-4">
            {/* 카메라 버튼 */}
            <button
              onClick={onSelectCamera}
              className="w-full h-[72px] rounded-3xl flex items-center justify-center gap-4 active:scale-95 transition-transform"
              style={{
                background: "linear-gradient(135deg, #AD1D7D 0%, #FFAFD7 100%)",
              }}
            >
              <span
                className="material-symbols-outlined text-white text-3xl"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                photo_camera
              </span>
              <span className="text-white text-[22px] font-bold">카메라로 촬영</span>
            </button>

            {/* 갤러리 버튼 */}
            <button
              onClick={onSelectGallery}
              className="w-full h-[72px] rounded-3xl bg-surface-container-lowest border-2 border-secondary flex items-center justify-center gap-4 active:scale-95 transition-transform"
            >
              <span className="material-symbols-outlined text-secondary text-3xl">image</span>
              <span className="text-secondary text-[22px] font-bold">갤러리에서 선택</span>
            </button>
          </div>

          {/* 닫기 버튼 */}
          <button
            onClick={onClose}
            className="w-full pt-4 text-on-surface-variant text-lg font-medium text-center hover:text-on-surface transition-colors"
          >
            닫기
          </button>
        </div>
      </div>
    </>
  );
};

export default ImageSourceModal;
