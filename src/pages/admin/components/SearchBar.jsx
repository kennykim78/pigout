import { useEffect, useRef, useState } from "react";

/**
 * SearchBar - 디바운스(~300ms) 텍스트 검색 입력 + 선택적 즉시 제출.
 *
 * Props:
 *  - placeholder?: string
 *  - onSearch: (term: string) => void  (디바운스 후 + 제출 시 호출)
 *  - debounceMs?: number (기본 300)
 *  - initialValue?: string
 */

const SearchBar = ({
  placeholder = "검색...",
  onSearch,
  debounceMs = 300,
  initialValue = "",
}) => {
  const [value, setValue] = useState(initialValue);
  const timerRef = useRef(null);
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;

  // 디바운스: value 변경 시 debounceMs 후 onSearch 호출
  useEffect(() => {
    timerRef.current = setTimeout(() => {
      if (typeof onSearchRef.current === "function") {
        onSearchRef.current(value.trim());
      }
    }, debounceMs);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [value, debounceMs]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (timerRef.current) clearTimeout(timerRef.current);
    if (typeof onSearchRef.current === "function") {
      onSearchRef.current(value.trim());
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex w-full max-w-md gap-2">
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 rounded-lg border border-outline bg-surface-container-lowest px-4 py-2.5 text-sm text-on-surface outline-none transition-colors focus:border-secondary"
      />
      <button
        type="submit"
        className="rounded-lg bg-secondary px-5 py-2.5 text-sm font-semibold text-on-secondary transition-transform active:scale-[0.98]"
      >
        검색
      </button>
    </form>
  );
};

export default SearchBar;
