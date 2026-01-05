import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";

/**
 * Framer Stacking Card 컴포넌트
 * 각 카드가 스크롤 시 상단에 겹쳐 쌓이는 효과
 *
 * @param {number} index - 카드의 인덱스 (0부터 시작)
 * @param {number} totalCards - 전체 카드 수
 * @param {React.ReactNode} children - 카드 내용
 * @param {boolean} isActive - 현재 활성화된 카드인지
 */
const StackingCard = ({ index, totalCards, children, isActive }) => {
  const cardRef = useRef(null);

  // 스크롤 진행도 추적
  const { scrollYProgress } = useScroll({
    target: cardRef,
    offset: ["start end", "end start"],
  });

  // 스크롤에 따른 scale 변환 (지나간 카드는 축소)
  // 카드가 위로 스크롤될수록 0.9까지 축소
  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [1, 1, 0.92]);

  // 상단 여백 계산: 각 카드마다 다른 top 오프셋으로 겹침 효과
  // 첫 번째 카드: 60px, 두 번째: 80px, 세 번째: 100px...
  const topOffset = 60 + index * 20;

  // 스크롤에 따른 opacity 변환 (지나간 카드는 흐리게)
  const opacity = useTransform(
    scrollYProgress,
    [0, 0.5, 0.8, 1],
    [1, 1, 0.7, 0.5]
  );

  return (
    <motion.div
      ref={cardRef}
      className={`result2-stack__card ${isActive ? "active" : ""}`}
      style={{
        scale,
        opacity,
        top: topOffset,
        zIndex: totalCards - index, // 나중 카드일수록 위에 표시
      }}
    >
      {children}
    </motion.div>
  );
};

export default StackingCard;
