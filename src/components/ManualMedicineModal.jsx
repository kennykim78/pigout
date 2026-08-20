import { useState, useEffect } from "react";

/**
 * ManualMedicineModal - 검색으로 찾지 못한 제품을 직접 입력해 등록하는 폼 모달.
 *
 * 기존에는 브라우저 기본 prompt 를 두 번 연달아 띄웠다. 안드로이드 WebView 에서
 * 기본 다이얼로그는 스타일이 앱과 완전히 어긋나고, 입력 취소/빈 값 처리도
 * 기기마다 제각각이라 폼 모달로 교체했다.
 *
 * Props:
 *  - isOpen: boolean
 *  - onSubmit: ({ itemName, entpName }) => void  entpName 은 비워두면 "(정보 없음)"
 *  - onClose: () => void
 *  - busy?: boolean
 */

const FALLBACK_ENTP_NAME = "(정보 없음)";

const ManualMedicineModal = ({ isOpen, onSubmit, onClose, busy = false }) => {
  const [itemName, setItemName] = useState("");
  const [entpName, setEntpName] = useState("");

  // 닫혔다 다시 열릴 때 이전 입력이 남지 않도록 초기화
  useEffect(() => {
    if (isOpen) {
      setItemName("");
      setEntpName("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const trimmedName = itemName.trim();

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!trimmedName || busy) return;
    onSubmit({
      itemName: trimmedName,
      entpName: entpName.trim() || FALLBACK_ENTP_NAME,
    });
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-6">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={busy ? undefined : onClose}
      />

      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-sm rounded-[24px] bg-surface-container-lowest p-7 shadow-2xl"
      >
        <h1 className="mb-2 text-[20px] font-bold text-on-surface">
          직접 등록하기
        </h1>
        <p className="mb-5 text-[14px] leading-relaxed text-on-surface-variant">
          검색으로 찾지 못한 제품을 직접 입력해 등록합니다.
        </p>

        <label className="mb-1.5 block text-[14px] font-semibold text-on-surface">
          제품명
        </label>
        <input
          autoFocus
          value={itemName}
          onChange={(e) => setItemName(e.target.value)}
          maxLength={100}
          placeholder="예) 타이레놀정 500mg"
          className="mb-4 w-full rounded-xl border border-outline-variant bg-surface px-4 py-3 text-[16px] text-on-surface outline-none focus:border-secondary"
        />

        <label className="mb-1.5 block text-[14px] font-semibold text-on-surface">
          제조사 <span className="font-normal text-on-surface-variant">(선택)</span>
        </label>
        <input
          value={entpName}
          onChange={(e) => setEntpName(e.target.value)}
          maxLength={100}
          placeholder="비워두면 '(정보 없음)'으로 등록됩니다"
          className="mb-6 w-full rounded-xl border border-outline-variant bg-surface px-4 py-3 text-[16px] text-on-surface outline-none focus:border-secondary"
        />

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-[52px] flex-1 rounded-xl border border-outline bg-surface-container-low text-lg font-bold text-on-surface-variant transition-transform active:scale-[0.98] disabled:opacity-50"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={!trimmedName || busy}
            className="h-[52px] flex-1 rounded-xl bg-secondary text-lg font-bold text-on-secondary shadow-md transition-transform active:scale-[0.98] disabled:opacity-40 disabled:shadow-none disabled:active:scale-100"
          >
            {busy ? "등록 중..." : "등록"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default ManualMedicineModal;
