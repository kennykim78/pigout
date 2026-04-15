/**
 * 음식 이름 기반으로 적절한 servingSize를 추론하는 함수
 * DB에 없는 음식의 AI 분석 시 사용
 */
export function inferServingSize(foodName: string): string {
  const name = foodName.toLowerCase();

  if (
    name.includes("차") ||
    name.includes("커피") ||
    name.includes("라떼") ||
    name.includes("주스") ||
    name.includes("음료") ||
    name.includes("우유") ||
    name.includes("콜라") ||
    name.includes("사이다") ||
    name.includes("에이드") ||
    name.includes("스무디") ||
    name.includes("쉐이크") ||
    name.includes("물")
  ) {
    return "200ml";
  }

  if (
    name.includes("소주") ||
    name.includes("맥주") ||
    name.includes("막걸리") ||
    name.includes("와인") ||
    name.includes("위스키")
  ) {
    return name.includes("소주") ? "50ml" : "300ml";
  }

  if (
    name.includes("탕") ||
    name.includes("찌개") ||
    name.includes("국") ||
    name.includes("전골") ||
    name.includes("샤브샤브")
  ) {
    return "1인분";
  }

  if (
    name.includes("면") ||
    name.includes("국수") ||
    name.includes("라면") ||
    name.includes("우동") ||
    name.includes("소바") ||
    name.includes("파스타") ||
    name.includes("스파게티") ||
    name.includes("짬뽕") ||
    name.includes("짜장")
  ) {
    return "1인분";
  }

  if (name.includes("밥") || name.includes("죽") || name.includes("리조또")) {
    return name.includes("죽") ? "1인분" : "1공기";
  }

  if (name.includes("김밥") || name.includes("롤")) {
    return "1줄";
  }

  if (
    name.includes("빵") ||
    name.includes("토스트") ||
    name.includes("샌드위치") ||
    name.includes("버거") ||
    name.includes("도넛") ||
    name.includes("베이글")
  ) {
    return "1개";
  }

  if (
    name.includes("케이크") ||
    name.includes("타르트") ||
    name.includes("파이")
  ) {
    return "1조각";
  }

  if (name.includes("피자")) {
    return "2조각";
  }

  if (
    name.includes("치킨") ||
    (name.includes("닭") && (name.includes("구이") || name.includes("튀김")))
  ) {
    return "2조각";
  }

  if (
    name.includes("사과") ||
    name.includes("배") ||
    name.includes("바나나") ||
    name.includes("오렌지") ||
    name.includes("귤") ||
    name.includes("감") ||
    name.includes("복숭아") ||
    name.includes("수박") ||
    name.includes("멜론")
  ) {
    return "1개";
  }

  if (name.includes("계란") || name.includes("달걀") || name.includes("에그")) {
    return "1개";
  }

  if (name.includes("만두")) {
    return "5개";
  }

  if (name.includes("초밥") || name.includes("스시")) {
    return "8개";
  }

  if (name.includes("아이스크림") || name.includes("젤라또")) {
    return "1개";
  }

  if (
    name.includes("쿠키") ||
    name.includes("과자") ||
    name.includes("비스킷")
  ) {
    return "3개";
  }

  if (
    name.includes("삼겹살") ||
    name.includes("갈비") ||
    name.includes("불고기") ||
    name.includes("스테이크") ||
    name.includes("등심") ||
    name.includes("안심")
  ) {
    return "200g";
  }

  return "1인분";
}

export function parseServingSize(serving: string): { amount: number; unit: string } {
  const match = serving.match(/(\d+(?:\.\d+)?)\s*([^\d\s]+)/);
  if (!match) return { amount: 1, unit: "인분" };
  return {
    amount: Math.round(parseFloat(match[1])) || 1,
    unit: match[2] || "인분",
  };
}
