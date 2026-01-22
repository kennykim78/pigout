import React from "react";
import "./GradientBubbles.scss";

/**
 * GradientBubbles Component
 * Main 화면과 IntroSplash 화면에서 공통으로 사용되는 모핑 그라데이션 버블 애니메이션 컴포넌트입니다.
 *
 * @param {string} filterId - SVG 필터 ID (기본값: "goo-filter")
 * @param {string} className - 추가적인 스타일 클래스
 */
const GradientBubbles = ({ filterId = "goo-filter", className = "" }) => {
  return (
    <>
      {/* SVG 필터 정의 - Goo/Morphing 효과 */}
      <svg
        style={{
          position: "absolute",
          width: 0,
          height: 0,
          pointerEvents: "none",
        }}
      >
        <defs>
          <filter id={filterId}>
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation="10"
              result="blur"
            />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -8"
              result="goo"
            />
            <feBlend in="SourceGraphic" in2="goo" />
          </filter>
        </defs>
      </svg>

      <div
        className={`gradient-bubbles ${className}`}
        style={{ filter: `url(#${filterId})` }}
      >
        <div className="gradient-bubbles__bubble gradient-bubbles__bubble--1"></div>
        <div className="gradient-bubbles__bubble gradient-bubbles__bubble--2"></div>
        <div className="gradient-bubbles__bubble gradient-bubbles__bubble--3"></div>
        <div className="gradient-bubbles__bubble gradient-bubbles__bubble--4"></div>
        <div className="gradient-bubbles__bubble gradient-bubbles__bubble--5"></div>
      </div>
    </>
  );
};

export default GradientBubbles;
