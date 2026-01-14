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

      // 건강기능식품 관련 카테고리 필터링
      const healthCategories = [
        "건강식품",
        "영양제",
        "비타민",
        "보조식품",
        "건강기능식품",
      ];
      const excludeKeywords = [
        "케이스",
        "보관함",
        "공병",
        "파우치",
        "가방",
        "휴대용기",
      ];

      const filteredItems = items.filter((item: any) => {
        const title = item.title?.toLowerCase() || "";
        const category = (
          item.category1 +
          item.category2 +
          item.category3 +
          item.category4
        ).toLowerCase();

        // 제외 키워드 체크
        if (excludeKeywords.some((kw) => title.includes(kw))) return false;

        // 카테고리 또는 타이틀에 건강 관련 키워드
        return healthCategories.some(
          (cat) => category.includes(cat) || title.includes(cat.toLowerCase())
        );
      });

      // 중복 제거 (제품명 기준)
      const seen = new Set<string>();
      const uniqueItems = filteredItems.filter((item: any) => {
        const normalizedTitle = this.normalizeProductName(item.title);
        if (seen.has(normalizedTitle)) return false;
        seen.add(normalizedTitle);
        return true;
      });

      // 반환 형태: 이미지 포함 (카드 UI용)
      const results = uniqueItems.map((item: any) => ({
        itemName: this.cleanHtml(item.title),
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
