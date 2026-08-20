import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import axios from "axios";

/**
 * 음식 대표 이미지 조회.
 *
 * 실제로 쓰이는 경로는 위키백과 썸네일과 YouTube 썸네일 두 가지뿐이다
 * (`FoodService.getRepresentativeImage`). 예전에 있던 Unsplash / Google 이미지 검색 /
 * OG 이미지 크롤링 / Gemini 번역 경로는 호출부가 하나도 없는 죽은 코드여서 제거했다 —
 * 임의의 웹 이미지를 끌어다 쓰는 경로가 사라지면서 저작권 리스크 표면도 함께 줄었다.
 */
@Injectable()
export class ImageService {
  private readonly logger = new Logger(ImageService.name);

  // GeminiClient / SupabaseService 는 제거된 번역·검색 경로 전용이었다.
  // 남은 두 메서드는 외부 HTTP 조회만 하므로 ConfigService 만 필요하다.
  constructor(private readonly configService: ConfigService) {}


  /**
   * YouTube에서 관련 영상 검색 및 썸네일/링크 반환
   */
  async searchYoutubeContent(
    keyword: string
  ): Promise<{ link: string; imageUrl: string; videoId?: string } | null> {
    const apiKey = this.configService.get<string>("GOOGLE_SEARCH_API_KEY");
    const cx = this.configService.get<string>("GOOGLE_SEARCH_CX");

    if (!apiKey || !cx) {
      this.logger.warn("Google Search API Key or CX is missing for Youtube");
      return null;
    }

    try {
      const response = await axios.get(
        "https://www.googleapis.com/customsearch/v1",
        {
          params: {
            key: apiKey,
            cx: cx,
            q: `site:youtube.com ${keyword}`,
            num: 1,
          },
        }
      );

      if (response.data.items && response.data.items.length > 0) {
        const item = response.data.items[0];
        const link = item.link;
        let imageUrl = "";

        // 1. CSE 메타데이터에서 썸네일 추출 시도
        if (item.pagemap?.cse_image?.[0]?.src) {
          imageUrl = item.pagemap.cse_image[0].src;
        } else if (item.pagemap?.cse_thumbnail?.[0]?.src) {
          imageUrl = item.pagemap.cse_thumbnail[0].src;
        }

        // 2. 실패 시 URL에서 Video ID 추출하여 직접 생성
        if (!imageUrl && link.includes("watch?v=")) {
          const videoId = link.split("v=")[1]?.split("&")[0];
          if (videoId) {
            imageUrl = `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
          }
        }

        return { link, imageUrl };
      }
      return null;
    } catch (error) {
      this.logger.error(
        `Youtube Search failed for ${keyword}: ${error.message}`
      );
      return null;
    }
  }




  /**
   * Wikipedia Open API를 사용하여 음식의 대표 이미지 검색 및 직접 썸네일 URL 반환
   * - 다운로드 및 스토리지 재업로드 없이 위키백과의 고속 CDN URL을 다이렉트로 사용하므로 지연 시간 최소화
   */
  async searchWikipediaImage(foodName: string): Promise<string | null> {
    try {
      console.log(`[Wikipedia API] 저용량 썸네일 검색 시작: ${foodName}`);
      const response = await axios.get("https://ko.wikipedia.org/w/api.php", {
        params: {
          action: "query",
          prop: "pageimages",
          format: "json",
          piprop: "thumbnail",
          pithumbsize: 200, // 저용량 썸네일 크기 (200px) 지정
          titles: foodName,
          redirects: 1, // 리다이렉트 자동 수행 (예: 소고기 -> 쇠고기)
        },
        headers: {
          "User-Agent": "CheckYak/1.0 (https://checkyak.wemeet.co.kr; kenny@wemeet.co.kr)"
        },
        timeout: 1500, // 빠른 분석을 위해 타임아웃 1.5초 유지
      });

      const pages = response.data?.query?.pages;
      if (pages) {
        const pageId = Object.keys(pages)[0];
        if (pageId && pageId !== "-1") {
          const thumbnail = pages[pageId]?.thumbnail;
          if (thumbnail?.source) {
            console.log(`[Wikipedia API] 저용량 썸네일 매칭 성공:`, thumbnail.source);
            return thumbnail.source;
          }
        }
      }
      console.log(`[Wikipedia API] 매칭 실패: ${foodName} -> 디폴트 아이콘 사용하도록 null 반환`);
      return null;
    } catch (error) {
      this.logger.warn(`[Wikipedia API] 검색 실패: ${error.message} -> null 반환`);
      return null;
    }
  }
}

