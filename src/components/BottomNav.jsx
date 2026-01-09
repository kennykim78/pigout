import { NavLink } from "react-router-dom";
import "./BottomNav.scss";

const BottomNav = () => {
  const leftItems = [
    { path: "/medicine", label: "내 약", icon: "pill" },
    { path: "/status", label: "내 상태", icon: "monitor_heart" },
  ];

  const centerItem = {
    path: "/main",
    label: "",
    icon: "center_focus_strong",
  };

  const rightItems = [
    { path: "/recommendation", label: "내 추천", icon: "thumb_up" },
    { path: "/lounge", label: "라운지", icon: "forum" },
  ];

  return (
    <nav className="bottom-nav">
      <div className="bottom-nav__container">
        {/* SVG 배경: 확실한 U자 형태의 홈 */}
        <svg
          className="bottom-nav__bg-svg"
          viewBox="0 0 375 80"
          preserveAspectRatio="none"
        >
          {/* 
            U자 형태 구현:
            - 시작점: x=128
            - 왼쪽 곡선: C145,0 (제어점1) 145,55 (제어점2 - 깊이) 187.5,55 (중앙 바닥)
            - 오른쪽 곡선: C230,55 (제어점1 - 깊이) 230,0 (제어점2) 247,0 (끝점)
            - 깊이(y)를 55로 설정하여 버튼을 충분히 감싸도록 함
          */}
          <path
            d="M0,20 Q0,0 20,0 L130,0 C145,0 155,5 160,15 Q187.5,55 215,15 C220,5 230,0 245,0 L355,0 Q375,0 375,20 L375,80 L0,80 Z"
            fill="#26262b"
          />
        </svg>

        <div className="bottom-nav__content">
          <div className="bottom-nav__left">
            {leftItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `bottom-nav__item ${
                    isActive ? "bottom-nav__item--active" : ""
                  }`
                }
              >
                <span className="material-symbols-rounded bottom-nav__icon">
                  {item.icon}
                </span>
                <span className="bottom-nav__label">{item.label}</span>
              </NavLink>
            ))}
          </div>

          <div className="bottom-nav__center-wrapper">
            <NavLink
              to={centerItem.path}
              className={({ isActive }) =>
                `bottom-nav__center ${
                  isActive ? "bottom-nav__center--active" : ""
                }`
              }
            >
              <span className="material-symbols-rounded">
                {centerItem.icon}
              </span>
            </NavLink>
          </div>

          <div className="bottom-nav__right">
            {rightItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `bottom-nav__item ${
                    isActive ? "bottom-nav__item--active" : ""
                  }`
                }
              >
                <span className="material-symbols-rounded bottom-nav__icon">
                  {item.icon}
                </span>
                <span className="bottom-nav__label">{item.label}</span>
              </NavLink>
            ))}
          </div>
        </div>
      </div>
    </nav>
  );
};

export default BottomNav;
