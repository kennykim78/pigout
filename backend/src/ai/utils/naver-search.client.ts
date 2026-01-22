import { Injectable } from "@nestjs/common";
import axios from "axios";

/**
 * 네이버 검색 API 클라이언트
 * - 백과사전 (encyc): 의약품 폴백용 (이미지 없음)
 * - 쇼핑 (shop): 건강기능식품 우선 검색용 (이미지 포함)
 */
@Injectable()
export class NaverSearchClient {
  private readonly clientId = process.env.NAVER_CLIENT_ID || "";
  private readonly clientSecret = process.env.NAVER_CLIENT_SECRET || "";
  private readonly baseUrl = "https://openapi.naver.com/v1/search";

  /**
   * 네이버 백과사전 검색 (의약품 폴백용)
   * @param query 검색어
   * @param display 결과 개수 (기본 20)
   * @returns { title, description }[] - 이미지 없음
   */
  async searchEncyc(query: string, display: number = 20): Promise<any[]> {
    if (!this.clientId || !this.clientSecret) {
      console.warn("[네이버 검색] API 키 미설정");
      return [];
    }

    try {
      console.log(`[네이버 백과] 검색: ${query}`);
      const response = await axios.get(`${this.baseUrl}/encyc.json`, {
        params: {
          query: query,
          display: display,
        },
        headers: {
          "X-Naver-Client-Id": this.clientId,
          "X-Naver-Client-Secret": this.clientSecret,
        },
        timeout: 10000,
      });

      const items = response.data?.items || [];

      // 의약품/건강 관련 결과만 필터링
      const filteredItems = items.filter((item: any) => {
        const title = item.title?.toLowerCase() || "";
        const desc = item.description?.toLowerCase() || "";
        const combined = title + desc;

        // 의약품/건강 관련 키워드
        const healthKeywords = [
          "약",
          "의약",
          "성분",
          "효능",
          "복용",
          "부작용",
          "건강",
          "영양",
          "비타민",
        ];
        return healthKeywords.some((keyword) => combined.includes(keyword));
      });

      // 반환 형태: 이미지 없음 (텍스트 리스트용)
      const results = filteredItems.map((item: any) => ({
        itemName: this.cleanHtml(item.title),
        description: this.cleanHtml(item.description),
        entpName: "네이버 백과",
        _source: "naver_encyc",
        _isNaverResult: true,
      }));

      console.log(`[네이버 백과] ${results.length}건 반환`);
      return results;
    } catch (error) {
      console.error("[네이버 백과] 검색 오류:", error.message);
      return [];
    }
  }

  /**
   * 네이버 쇼핑 검색 (건강기능식품용)
   * @param query 검색어
   * @param display 결과 개수 (기본 30)
   * @returns { title, image, brand }[] - 중복 제거됨
   */
  async searchShop(query: string, display: number = 30): Promise<any[]> {
    if (!this.clientId || !this.clientSecret) {
      console.warn("[네이버 검색] API 키 미설정");
      return [];
    }

    try {
      // 건강기능식품 관련 키워드 추가
      const searchQuery = `${query} 건강기능식품`;
      console.log(`[네이버 쇼핑] 검색: ${searchQuery}`);

      const response = await axios.get(`${this.baseUrl}/shop.json`, {
        params: {
          query: searchQuery,
          display: display,
          sort: "sim", // 정확도순
        },
        headers: {
          "X-Naver-Client-Id": this.clientId,
          "X-Naver-Client-Secret": this.clientSecret,
        },
        timeout: 10000,
      });

      const items = response.data?.items || [];

      // 🆕 강화된 건강기능식품 카테고리 필터링
      const healthCategories = [
        "건강식품",
        "영양제",
        "비타민",
        "보조식품",
        "건강기능식품",
        "홍삼",
        "유산균",
        "프로바이오틱스",
        "오메가",
        "루테인",
        "밀크씨슬",
        "콜라겐",
        "칼슘",
        "마그네슘",
        "철분",
        "아연",
        "글루코사민",
        "코엔자임",
        "프로폴리스",
      ];

      // 🆕 강화된 제외 키워드 (비관련 상품 필터링)
      const excludeKeywords = [
        "케이스",
        "보관함",
        "공병",
        "파우치",
        "가방",
        "휴대용기",
        "피규어",
        "인형",
        "의류",
        "티셔츠",
        "액세서리",
        "스티커",
        "책",
        "도서",
        "잡지",
        "화장품",
        "샴푸",
        "바디워시",
        "핸드크림",
        "팩",
        "마스크팩",
        "음료",
        "커피",
        "차",
        "쿠키",
        "과자",
        "초콜릿",
        "사탕",
      ];

      const filteredItems = items.filter((item: any) => {
        const title = item.title?.toLowerCase() || "";
        const category = (
          item.category1 +
          item.category2 +
          item.category3 +
          item.category4
        ).toLowerCase();

        // 제외 키워드 체크 (엄격)
        if (excludeKeywords.some((kw) => title.includes(kw))) return false;

        // 🆕 카테고리 또는 타이틀에 건강기능식품 관련 키워드 필수
        const hasHealthKeyword = healthCategories.some(
          (cat) => category.includes(cat) || title.includes(cat.toLowerCase()),
        );

        // 건강기능식품 관련 키워드가 없으면 제외
        if (!hasHealthKeyword) return false;

        return true;
      });

      // 중복 제거 (제품명 기준)
      const seen = new Set<string>();
      const uniqueItems = filteredItems.filter((item: any) => {
        const normalizedTitle = this.normalizeProductName(item.title);
        if (seen.has(normalizedTitle)) return false;
        seen.add(normalizedTitle);
        return true;
      });

      // 🆕 반환 형태: 정제된 제품명 사용 (판매명 → 실제 제품명)
      const results = uniqueItems.map((item: any) => ({
        itemName: this.extractProductName(item.title, item.brand), // 🆕 정제된 제품명
        originalTitle: this.cleanHtml(item.title), // 원본 판매명 보존
        image: item.image || "",
        entpName: item.brand || item.mall || "정보 없음",
        price: item.lprice || "",
        _source: "naver_shop",
        _isNaverResult: true,
        _isHealthFunctionalFood: true,
      }));

      console.log(`[네이버 쇼핑] ${results.length}건 반환 (중복 제거됨)`);
      return results;
    } catch (error) {
      console.error("[네이버 쇼핑] 검색 오류:", error.message);
      return [];
    }
  }

  /**
   * 🆕 판매명에서 순수 제품명 추출
   * 프로모션 문구, 수량, 할인 정보 등을 제거
   * @param title 원본 판매명 (예: "◆NEW◆종근당건강 루테인 오메가3 60정 2개월분 1+1")
   * @param brand 브랜드명 (예: "종근당건강")
   * @returns 정제된 제품명 (예: "루테인 오메가3")
   */
  private extractProductName(title: string, brand?: string): string {
    if (!title) return "";

    let cleaned = this.cleanHtml(title);

    // 1. 특수문자 및 프로모션 마커 제거
    cleaned = cleaned.replace(/[◆★☆●○◎■□▲△▼▽♣♠♥♦]/g, "");
    cleaned = cleaned.replace(/\[.*?\]/g, ""); // [NEW], [특가] 등
    cleaned = cleaned.replace(/\(.*?\)/g, ""); // (1+1), (2개월분) 등

    // 2. 프로모션 키워드 제거
    const promoKeywords = [
      "NEW",
      "BEST",
      "HOT",
      "SALE",
      "특가",
      "할인",
      "무료배송",
      "당일발송",
      "1+1",
      "2+1",
      "사은품",
      "증정",
      "이벤트",
      "한정",
      "최저가",
      "추천",
      "인기",
      "베스트",
      "MD추천",
      "단독",
    ];
    promoKeywords.forEach((kw) => {
      cleaned = cleaned.replace(new RegExp(kw, "gi"), "");
    });

    // 3. 수량/용량 표기 제거 (뒤에 붙는 것만)
    cleaned = cleaned.replace(/\s*\d+정\s*/g, " ");
    cleaned = cleaned.replace(/\s*\d+캡슐\s*/g, " ");
    cleaned = cleaned.replace(/\s*\d+포\s*/g, " ");
    cleaned = cleaned.replace(/\s*\d+개월분\s*/g, " ");
    cleaned = cleaned.replace(/\s*\d+일분\s*/g, " ");
    cleaned = cleaned.replace(/\s*\d+mg\s*/gi, " ");
    cleaned = cleaned.replace(/\s*\d+g\s*/gi, " ");
    cleaned = cleaned.replace(/\s*\d+ml\s*/gi, " ");
    cleaned = cleaned.replace(/\s*x\s*\d+\s*/gi, " "); // x3, x10 등
    cleaned = cleaned.replace(/\s*\d+개\s*/g, " ");
    cleaned = cleaned.replace(/\s*\d+박스\s*/g, " ");
    cleaned = cleaned.replace(/\s*\d+병\s*/g, " ");

    // 4. 브랜드명이 앞에 있으면 제거 (제조사 필드에 이미 있음)
    if (brand) {
      const brandLower = brand.toLowerCase();
      if (cleaned.toLowerCase().startsWith(brandLower)) {
        cleaned = cleaned.substring(brand.length);
      }
    }

    // 5. 공백 정리
    cleaned = cleaned.replace(/\s+/g, " ").trim();

    // 6. 너무 짧으면 원본 반환
    if (cleaned.length < 3) {
      return this.cleanHtml(title);
    }

    return cleaned;
  }

  /**
   * HTML 태그 제거
   */
  private cleanHtml(text: string): string {
    if (!text) return "";
    return text.replace(/<[^>]*>/g, "").trim();
  }

  /**
   * 제품명 정규화 (중복 제거용)
   */
  private normalizeProductName(title: string): string {
    if (!title) return "";
    // HTML 태그 제거, 소문자 변환, 특수문자/공백 제거
    return this.cleanHtml(title)
      .toLowerCase()
      .replace(/[^a-z가-힣0-9]/g, "")
      .substring(0, 30); // 앞 30자만 비교
  }
}
