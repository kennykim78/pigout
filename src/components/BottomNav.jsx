import { NavLink } from "react-router-dom";
import { useState, useEffect } from "react";

const BottomNav = () => {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const originalHeight = window.innerHeight;
    
    const handleResize = () => {
      // 높이가 오리지널보다 150px 이상 줄어들었을 경우 키보드가 켜진 것으로 판단하여 숨김
      if (window.innerHeight < originalHeight - 150) {
        setIsVisible(false);
      } else {
        setIsVisible(true);
      }
    };

    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  if (!isVisible) return null;

  return (
    <nav className="fixed bottom-0 w-full max-w-md mx-auto bg-surface/70 backdrop-blur-[12px] border-t border-surface-container/30 z-[40]" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="flex h-[76px]">
        
        {/* 음식 체크 탭 (/main) */}
        <NavLink
          to="/main"
          className={({ isActive }) =>
            `flex-1 flex flex-col items-center justify-center gap-1 relative group w-1/2 ${
              isActive ? "text-secondary" : "text-on-surface-variant/70"
            } hover:text-primary transition-colors`
          }
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <div className="absolute top-0 w-12 h-[3px] bg-secondary rounded-b-full shadow-[0_2px_8px_rgba(173,29,125,0.4)]"></div>
              )}
              <span 
                className={`material-symbols-outlined transition-colors ${isActive ? "text-secondary" : ""}`} 
                style={{ fontSize: "28px", fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
              >
                restaurant
              </span>
              <span className={`text-[12px] tracking-tight transition-colors ${isActive ? "font-semibold text-secondary" : "font-medium"}`}>
                음식 체크
              </span>
            </>
          )}
        </NavLink>

        {/* 약 체크 탭 (/medicine) */}
        <NavLink
          to="/medicine"
          className={({ isActive }) =>
            `flex-1 flex flex-col items-center justify-center gap-1 relative group w-1/2 ${
              isActive ? "text-secondary" : "text-on-surface-variant/70"
            } hover:text-primary transition-colors`
          }
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <div className="absolute top-0 w-12 h-[3px] bg-secondary rounded-b-full shadow-[0_2px_8px_rgba(173,29,125,0.4)]"></div>
              )}
              <span 
                className={`material-symbols-outlined transition-colors ${isActive ? "text-secondary" : ""}`} 
                style={{ fontSize: "28px", fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
              >
                pill
              </span>
              <span className={`text-[12px] tracking-tight transition-colors ${isActive ? "font-semibold text-secondary" : "font-medium"}`}>
                약 체크
              </span>
            </>
          )}
        </NavLink>

      </div>
    </nav>
  );
};

export default BottomNav;

