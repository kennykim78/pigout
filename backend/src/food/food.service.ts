import { Injectable, HttpException, HttpStatus } from "@nestjs/common";
import { SupabaseService } from "../supabase/supabase.service";
import { AiService } from "../ai/ai.service";
import { OpenDataService } from "../opendata/opendata.service";
import { ExternalApiClient } from "../ai/utils/external-api.client";
import { UsersService } from "../users/users.service";
import { ImageService } from "../image/image.service";

/**
 * 음식 이름 기반으로 적절한 servingSize를 추론하는 함수
 * DB에 없는 음식의 AI 분석 시 사용
 */
function inferServingSize(foodName: string): string {
  const name = foodName.toLowerCase();

  // 음료류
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

  // 술류
  if (
    name.includes("소주") ||
    name.includes("맥주") ||
    name.includes("막걸리") ||
    name.includes("와인") ||
    name.includes("위스키")
  ) {
    return name.includes("소주") ? "50ml" : "300ml";
  }

  // 국물/찌개/탕류
  if (
    name.includes("탕") ||
    name.includes("찌개") ||
    name.includes("국") ||
    name.includes("전골") ||
    name.includes("샤브샤브")
  ) {
    return "1인분";
  }

  // 면류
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

  // 밥류
  if (name.includes("밥") || name.includes("죽") || name.includes("리조또")) {
    return name.includes("죽") ? "1인분" : "1공기";
  }

  // 김밥/롤류
  if (name.includes("김밥") || name.includes("롤")) {
    return "1줄";
  }

  // 빵류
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

  // 케이크/디저트
  if (
    name.includes("케이크") ||
    name.includes("타르트") ||
    name.includes("파이")
  ) {
    return "1조각";
  }

  // 피자
  if (name.includes("피자")) {
    return "2조각";
  }

  // 치킨
  if (
    name.includes("치킨") ||
    (name.includes("닭") && (name.includes("구이") || name.includes("튀김")))
  ) {
    return "2조각";
  }

  // 과일류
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

  // 계란류
  if (name.includes("계란") || name.includes("달걀") || name.includes("에그")) {
    return "1개";
  }

  // 만두류
  if (name.includes("만두")) {
    return "5개";
  }

  // 초밥류
  if (name.includes("초밥") || name.includes("스시")) {
    return "8개";
  }

  // 아이스크림
  if (name.includes("아이스크림") || name.includes("젤라또")) {
    return "1개";
  }

  // 쿠키/과자류
  if (
    name.includes("쿠키") ||
    name.includes("과자") ||
    name.includes("비스킷")
  ) {
    return "3개";
  }

  // 고기류 (구이)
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

  // 기본값: 1인분 (g 보다 자연스러움)
  return "1인분";
}

function parseServingSize(serving: string): { amount: number; unit: string } {
  const match = serving.match(/(\d+(?:\.\d+)?)\s*([^\d\s]+)/);
  if (!match) return { amount: 1, unit: "인분" };
  return {
    amount: Math.round(parseFloat(match[1])) || 1,
    unit: match[2] || "인분",
  };
}

@Injectable()
export class FoodService {
  private geminiClient: any = null;

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly aiService: AiService,
    private readonly openDataService: OpenDataService,
    private readonly externalApiClient: ExternalApiClient,
    private readonly usersService: UsersService,
    private readonly imageService: ImageService,
  ) {
    // 의약품 검색 캐싱을 위해 SupabaseService 주입
    this.externalApiClient.setSupabaseService(supabaseService);
  }

  private async getGeminiClient() {
    if (!this.geminiClient) {
      const { GeminiClient } = await import("../ai/utils/gemini.client");
      const geminiApiKey = process.env.GEMINI_API_KEY;
      if (!geminiApiKey) {
        throw new Error("GEMINI_API_KEY가 설정되지 않았습니다.");
      }
      this.geminiClient = new GeminiClient(geminiApiKey);
    }
    return this.geminiClient;
  }

  async analyzeFood(
    foodName: string,
    image?: Express.Multer.File,
    diseases: string[] = [],
  ) {
    try {
      let imageUrl = null;
      let actualFoodName = foodName;

      // 이미지가 있으면 업로드 및 AI 분석
      if (image) {
        try {
          // 파일 확장자 추출
          const fileExtension = image.originalname.split(".").pop() || "jpg";
          // 안전한 파일명 생성 (타임스탬프 + 랜덤 문자열)
          const safeFileName = `${Date.now()}-${Math.random()
            .toString(36)
            .substring(7)}.${fileExtension}`;
          const uploadResult = await this.supabaseService.uploadImage(
            image.buffer,
            safeFileName,
          );
          imageUrl = uploadResult.publicUrl;
          console.log("이미지 업로드 성공:", imageUrl);

          // AI로 이미지 분석하여 음식명 추출
          console.log("AI 이미지 분석 시작...");
          const imageBase64 = image.buffer.toString("base64");

          // Gemini Vision API 호출
          const { GeminiClient } = await import("../ai/utils/gemini.client");
          const geminiApiKey = process.env.GEMINI_API_KEY;
          if (!geminiApiKey) {
            console.warn("GEMINI_API_KEY가 설정되지 않음. 기본 음식명 사용.");
          } else {
            const geminiClient = new GeminiClient(geminiApiKey);
            const visionResult =
              await geminiClient.analyzeImageForFood(imageBase64);

            console.log("AI 분석 결과:", visionResult);

            // 유효하지 않은 이미지 거부
            if (!visionResult.isValid) {
              throw new HttpException(
                visionResult.rejectReason ||
                  "촬영하신 이미지가 음식이나, 약품, 건강보조제가 아닙니다.",
                HttpStatus.BAD_REQUEST,
              );
            }

            // AI가 추출한 음식명 사용
            actualFoodName = visionResult.itemName;
            console.log("AI가 추출한 음식명:", actualFoodName);
          }
        } catch (uploadError) {
          if (uploadError instanceof HttpException) {
            throw uploadError; // 유효성 검증 에러는 그대로 던짐
          }
          console.warn("이미지 처리 실패 (계속 진행):", uploadError.message);
          // 이미지 처리 실패해도 분석은 계속 진행
        }
      } else {
        // [New] 텍스트 분석 시 이미지 우선순위:
        // 1. 타 사용자가 업로드한 동일 음식 이미지 (UGC 재활용)
        // 2. Unsplash 이미지 (번역 -> 검색)

        console.log(
          "이미지 미업로드 - 기존 DB 이미지 검색 시도:",
          actualFoodName,
        );

        let reusedImage = false;
        try {
          // 1. 기존 DB에서 검색
          const existingImageUrl =
            await this.supabaseService.findExistingFoodImage(actualFoodName);

          if (existingImageUrl) {
            imageUrl = existingImageUrl;
            reusedImage = true;
            console.log("기존 사용자 이미지 재활용 성공:", imageUrl);
          } else {
            // 2. YouTube 검색 시도 (Unsplash 대체)
            console.log(
              "기존 이미지 없음 - YouTube 검색 시도:",
              actualFoodName,
            );
            const ytResult = await this.imageService.searchYoutubeContent(
              `${actualFoodName} 레시피`,
            );

            if (ytResult && ytResult.imageUrl) {
              const safeFileName = `food_yt_analysis_${Date.now()}`;
              imageUrl = await this.imageService.processAndUploadImage(
                ytResult.imageUrl,
                safeFileName,
              );
              console.log("YouTube 썸네일 이미지 생성 성공:", imageUrl);
            }
          }
        } catch (imgErr) {
          console.warn("이미지 확보 과정 실패:", imgErr.message);
        }

        if (reusedImage) {
          // 재활용된 이미지임을 표시하는 메타데이터 추가 등은 생략하고,
          // 분석 텍스트에만 살짝 힌트를 주거나(사용자 요청),
          // 여기서는 사용자 요청대로 "문구 삽입"은 분석 결과 텍스트에 포함시키는 것이 좋음.
        }
      }

      // AI 분석 로직 - 질병 정보 포함
      console.log("음식명:", actualFoodName);
      console.log("질병 정보:", diseases);

      // AI 분석 전 공공데이터 조회
      console.log("=== 공공데이터 조회 시작 ===");
      const publicData =
        await this.openDataService.getComprehensiveFoodData(actualFoodName);
      console.log("공공데이터 조회 완료:", publicData);

      // Gemini Flash로 공공데이터 기반 분석 수행
      let score = 70;
      let analysis = `${actualFoodName}에 대한 분석 결과입니다.`;
      let detailedAnalysis = null;

      try {
        const { GeminiClient } = await import("../ai/utils/gemini.client");
        const geminiApiKey = process.env.GEMINI_API_KEY;

        if (geminiApiKey) {
          const geminiClient = new GeminiClient(geminiApiKey);

          // 공공데이터 기반 간단 분석 (Flash 모델)
          const simpleAnalysis = await geminiClient.analyzeFoodSuitability(
            actualFoodName,
            diseases,
            publicData.nutrition.data, // 영양성분 데이터
            publicData, // 전체 공공데이터
          );

          console.log("Gemini 분석 결과:", simpleAnalysis);

          // AI가 계산한 적합도 점수 직접 사용
          score = simpleAnalysis.suitabilityScore || 65;

          console.log(`AI가 계산한 적합도 점수: ${score}`);

          // 간단 분석 텍스트 생성
          const diseaseNote =
            diseases.length > 0
              ? `\n\n선택하신 질병(${diseases.join(", ")})을 고려한 분석입니다.`
              : "";

          // 이미지 출처에 따른 문구 추가
          let imageNote = "";
          if (!image && imageUrl) {
            // 텍스트로 요청했지만 이미지가 생성된 경우
            imageNote =
              "\n(참고: 표시된 이미지는 동일/유사한 음식의 예시 이미지입니다.)";
          } else if (image) {
            // 직접 촬영/업로드한 경우
            imageNote =
              "\n(안내: 등록하신 이미지는 서비스 품질 향상을 위해 익명으로 활용될 수 있습니다.)";
          }

          const standardDisclaimer =
            "\n\n※ 본 분석 결과는 AI에 기반한 참고용 정보이며, 의학적 진단을 대신할 수 없습니다.";
          analysis = `${
            simpleAnalysis.summary || actualFoodName + "에 대한 분석"
          }${diseaseNote}${imageNote}${standardDisclaimer}`;

          // 상세 분석 - AI가 생성한 데이터 + 공공데이터 출처
          detailedAnalysis = {
            pros: simpleAnalysis.pros || [
              `${actualFoodName}은(는) 적절히 섭취하면 영양소를 공급할 수 있습니다.`,
              "다양한 식재료와 함께 드시면 영양 균형을 맞출 수 있습니다.",
            ],
            cons: simpleAnalysis.cons || [
              "과도한 섭취는 피하시는 것이 좋습니다.",
              "균형잡힌 식단의 일부로 섭취하세요.",
            ],
            summary: simpleAnalysis.summary || "",
            cookingTips: simpleAnalysis.cookingTips || [
              "신선한 재료를 사용하세요",
              "조리 시 염분과 당분을 적게 사용하세요",
              "채소를 많이 추가하면 더 건강해요",
            ],
            dataSources:
              simpleAnalysis.dataSources || publicData.dataSources || [],
          };

          console.log("AI 분석 완료 - 적합도 점수:", score);
          console.log("간단 분석:", analysis);
          console.log("상세 분석:", detailedAnalysis);
        } else {
          console.warn("GEMINI_API_KEY 없음 - 기본 분석 사용");
        }
      } catch (aiError) {
        console.error("AI 분석 중 오류 (기본값 사용):", aiError.message);

        // AI 실패 시에도 유용한 기본 분석 제공
        const diseaseNote =
          diseases.length > 0
            ? `\n\n선택하신 질병(${diseases.join(
                ", ",
              )})을 고려하여 섭취량에 주의해주세요.`
            : "";

        analysis = `${actualFoodName}에 대한 분석입니다. 균형있게 섭취하시면 좋습니다.${diseaseNote}`;

        detailedAnalysis = {
          pros: [
            `${actualFoodName}은(는) 적절히 섭취하면 영양소를 공급할 수 있습니다.`,
            "다양한 식재료와 함께 드시면 영양 균형을 맞출 수 있습니다.",
          ],
          cons:
            diseases.length > 0
              ? [
                  `${diseases.join(
                    ", ",
                  )} 질환이 있으시다면 섭취량에 주의가 필요합니다.`,
                  "과도한 섭취는 피하시는 것이 좋습니다.",
                ]
              : [
                  "과도한 섭취는 피하시는 것이 좋습니다.",
                  "균형잡힌 식단의 일부로 섭취하세요.",
                ],
          summary: `${actualFoodName}은(는) 균형있게 섭취하시면 좋습니다.`,
          cookingTips: [
            "신선한 재료를 사용하세요",
            "조리 시 염분과 당분을 적게 사용하세요",
            "채소를 많이 추가하면 더 건강해요",
          ],
        };
      }

      // 데이터베이스에 저장 (상세 분석 포함)
      console.log("DB 저장 데이터:", {
        foodName: actualFoodName,
        score,
        analysis: analysis.substring(0, 50) + "...",
      });

      const result = await this.supabaseService.saveFoodAnalysis({
        foodName: actualFoodName,
        imageUrl,
        score,
        analysis,
        diseases,
        detailedAnalysis: detailedAnalysis
          ? JSON.stringify(detailedAnalysis)
          : null,
      });

      console.log("DB 저장 완료:", result[0]);

      // 응답 데이터를 camelCase로 변환
      const responseData = {
        id: result[0].id,
        foodName: result[0].food_name,
        imageUrl: result[0].image_url,
        score: result[0].score,
        analysis: result[0].analysis,
        detailedAnalysis: detailedAnalysis, // 메모리에서만 전달
        createdAt: result[0].created_at,
      };

      console.log(">>> 클라이언트로 전송할 최종 응답:", {
        success: true,
        data: responseData,
        message: "음식 분석이 완료되었습니다.",
      });

      return {
        success: true,
        data: responseData,
        message: "음식 분석이 완료되었습니다.",
      };
    } catch (error) {
      console.error("음식 분석 오류:", error);

      // HttpException인 경우 그대로 던지기
      if (error instanceof HttpException) {
        throw error;
      }

      throw new HttpException(
        error.message || "음식 분석 중 오류가 발생했습니다.",
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async analyzeFoodByText(
    foodName: string,
    diseases: string[] = [],
    deviceId?: string,
    userProfile?: { age?: number; gender?: string },
  ) {
    try {
      // 텍스트만으로 분석 - 질병 정보 포함
      console.log("=== 음식 분석 시작 ===");
      console.log("음식명:", foodName);
      console.log("질병 정보:", diseases);
      console.log("기기 ID:", deviceId);
      if (userProfile && userProfile.age && userProfile.gender) {
        console.log(
          "환자 정보:",
          `${userProfile.age}세, ${
            userProfile.gender === "male" ? "남성" : "여성"
          }`,
        );
      }

      // 기기 ID로 사용자 ID 조회 (없으면 기본값 사용)
      let userId = "00000000-0000-0000-0000-000000000000";
      if (deviceId) {
        const foundUserId =
          await this.usersService.getUserIdByDeviceId(deviceId);
        if (foundUserId) {
          userId = foundUserId;
          console.log("사용자 ID:", userId);
        } else {
          // 기기 등록되지 않은 경우 자동 등록
          const newUser =
            await this.usersService.findOrCreateByDeviceId(deviceId);
          userId = newUser.id;
          console.log("새 사용자 자동 등록:", userId);
        }
      }

      // ================================================================
      // 🆕 점수 통일: Result01에서 이미 분석한 점수가 있으면 재사용
      // ================================================================
      const { normalizeFoodName } = require("./food-rules");
      const normalizedFoodName = normalizeFoodName(foodName);

      // 같은 음식+질병 조합으로 Result01 분석 기록 조회
      const supabase = this.supabaseService.getClient();
      const { data: existingResult01 } = await supabase
        .from("food_analysis")
        .select("score")
        .eq("food_name", normalizedFoodName)
        .eq("user_id", userId)
        .eq("analysis_mode", "quick")
        .contains("diseases", diseases)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      const baseScoreFromResult01 = existingResult01?.score;
      if (baseScoreFromResult01) {
        console.log(
          `[점수 통일] Result01 점수 재사용: ${baseScoreFromResult01}점`,
        );
      }
      // ================================================================

      // 1단계: 사용자 약물 정보 조회 (인메모리 캐시 적용)
      const medicines = await this.supabaseService.getUserMedicines(userId);

      console.log(`\n[1단계] 복용 약물: ${medicines?.length || 0}개`);

      // ================================================================
      // 캐시 체크: 동일한 음식+질병+약물 조합이 캐시에 있는지 확인 (Result02 - 전체분석)
      // ================================================================
      const medicineNames = (medicines || []).map((m: any) => m.name);
      const cacheKey = this.supabaseService.generateCacheKey(
        normalizedFoodName,
        diseases,
        medicineNames,
        "full",
      );
      console.log(
        `[Cache-Result02] 캐시 키 (full): ${cacheKey.substring(0, 16)}...`,
      );

      const cachedResult =
        await this.supabaseService.getCachedAnalysis(cacheKey);
      if (cachedResult) {
        console.log(
          `[Cache-Result02] ✅ 캐시 히트! 기존 분석 결과 사용 (히트 횟수: ${cachedResult.hit_count})`,
        );

        // Result02는 히스토리에 저장하지 않음 (Result01 레코드만 유지)
        // 캐시 데이터를 직접 반환
        const responseData = {
          id: cachedResult.id || "cached",
          foodName: cachedResult.food_name,
          score: cachedResult.score,
          analysis: cachedResult.analysis,
          detailedAnalysis: {
            ...cachedResult.detailed_analysis,
            cached: true,
            cacheHitCount: cachedResult.hit_count,
          },
          createdAt: cachedResult.created_at || new Date().toISOString(),
        };

        return {
          success: true,
          data: responseData,
          message: "상세 분석이 완료되었습니다. (캐시)",
          cached: true,
        };
      }

      console.log("[Cache-Result02] 캐시 미스. 새로운 상세 분석 수행...");
      // ================================================================

      // 2단계: e약은요 API로 각 약물의 상세 정보 조회 (핵심 API만 사용)
      // - 낱알식별, 허가정보 API 제거 (중복 + API 사용량 절약)
      // - e약은요에 주의사항, 상호작용, 효능 모두 포함됨
      const drugDetailsPromises = (medicines || []).map(
        async (medicine: any) => {
          try {
            const info = await this.externalApiClient.getMedicineInfo(
              medicine.name,
              3,
            );
            const publicData =
              Array.isArray(info) && info.length > 0 ? info[0] : null;

            return {
              name: medicine.name,
              userMedicineId: medicine.id,
              publicData,
              // API 소진 시 AI가 대체할 수 있도록 플래그 추가
              dataSource: publicData ? "e약은요" : "AI분석필요",
            };
          } catch (error) {
            console.warn(
              `[e약은요] ${medicine.name} 조회 실패, AI가 대체 분석:`,
              error.message,
            );
            return {
              name: medicine.name,
              userMedicineId: medicine.id,
              publicData: null,
              dataSource: "AI분석필요",
            };
          }
        },
      );

      const drugDetails = await Promise.all(drugDetailsPromises);
      const apiSuccessCount = drugDetails.filter(
        (d) => d.dataSource === "e약은요",
      ).length;
      const aiNeededCount = drugDetails.filter(
        (d) => d.dataSource === "AI분석필요",
      ).length;
      console.log(
        `\n[2단계] 약물 정보 조회 완료 (e약은요: ${apiSuccessCount}개, AI대체필요: ${aiNeededCount}개)`,
      );

      // 🆕 공공데이터에서 상호작용 경고 추출 (정확도 향상)
      const publicInteractionWarnings: string[] = [];
      drugDetails.forEach((drug) => {
        if (!drug.publicData) return;

        const targetText = [
          drug.publicData.intrcQesitm,
          drug.publicData.atpnQesitm,
          drug.publicData.atpnWarnQesitm,
        ]
          .filter(Boolean)
          .join(" ");

        if (!targetText) return;

        const patterns = [
          {
            keywords: ["술", "알코올", "음주"],
            msg: "알코올과 함께 복용 시 주의",
          },
          {
            keywords: ["우유", "유제품", "칼슘"],
            msg: "칼슘 함유 식품 섭취 시 간격 필요",
          },
          { keywords: ["자몽", "오렌지"], msg: "자몽/감귤류 섭취 시 주의" },
          {
            keywords: ["카페인", "커피", "녹차"],
            msg: "카페인 과다 섭취 주의",
          },
          {
            keywords: ["고지방"],
            msg: "고지방 식사와 함께 복용 시 흡수율 변화",
          },
          { keywords: ["칼륨", "바나나"], msg: "고칼륨 식품 섭취 시 주의" },
          {
            keywords: ["비타민K", "녹색채소"],
            msg: "비타민K 함유 식품 섭취 시 주의",
          },
          {
            keywords: ["치즈", "초콜릿", "티라민"],
            msg: "티라민 함유 식품 주의",
          },
        ];

        patterns.forEach(({ keywords, msg }) => {
          if (keywords.some((k) => targetText.includes(k))) {
            publicInteractionWarnings.push(
              `[식약처 데이터] ${drug.name}: ${msg}`,
            );
            console.log(`[상호작용 파싱] ${drug.name} -> ${msg}`);
          }
        });
      });

      // 보강 데이터: 식품영양성분 + 건강기능식품 API 조회
      // - 식품영양성분: 정확한 영양소 수치 확인
      // - 건강기능식품: 건강기능식품 검색 시 활용
      console.log(`\n[보강 데이터] 식품영양성분 / 건강기능식품 API 조회 중...`);

      let nutritionRows = [];
      let healthFoodRows = [];
      let publicDataFailed = false;

      try {
        [nutritionRows, healthFoodRows] = await Promise.all([
          this.externalApiClient.getFoodNutritionPublicData({
            foodName,
            numOfRows: 5,
          }),
          this.externalApiClient.getHealthFunctionalFoodList({
            productName: foodName,
            numOfRows: 5,
          }),
        ]);
      } catch (apiError) {
        console.warn("[보강 데이터] API 조회 실패:", apiError.message);
        publicDataFailed = true;
      }

      // 공공데이터 없을 경우 플래그 설정 (AI가 상세 분석 시 대체 데이터 생성하도록)
      const needAINutritionData = !nutritionRows || nutritionRows.length === 0;

      const supplementalPublicData = {
        nutrition: {
          source:
            nutritionRows?.length > 0
              ? "식품의약품안전처 식품영양성분DB"
              : "AI 지식 기반",
          items: nutritionRows || [],
          needAIFallback: needAINutritionData, // AI가 영양 정보 보강 필요
        },
        healthFunctionalFoods: {
          source:
            healthFoodRows?.length > 0
              ? "식품의약품안전처 건강기능식품정보"
              : "AI 지식 기반",
          items: healthFoodRows || [],
        },
        diseaseInfo: { source: "AI 지식 기반", items: [] },

        // 🆕 파싱된 약물 상호작용 경고 전달
        publicInteractionWarnings,

        publicDataFailed, // 공공데이터 전체 실패 여부
      };

      console.log("[보강 데이터] 결과:", {
        nutritionCount: nutritionRows?.length || 0,
        healthFoodCount: healthFoodRows?.length || 0,
        needAINutritionData,
        publicDataFailed,
      });

      // 3단계: 단일 통합 AI 분석 실행 (약물, 질병, 영양 종합)
      const geminiClient = await this.getGeminiClient();
      console.log(
        `\n[3단계] 단일 통합 AI 분석(generateUIOptimizedAnalysis) 실행 중...`,
      );

      const uiAnalysis = await geminiClient.generateUIOptimizedAnalysis(
        foodName,
        diseases,
        drugDetails,
        userProfile,
        supplementalPublicData,
      );

      console.log(
        "[3단계] 통합 분석 완료:",
        uiAnalysis.summary?.substring(0, 30) + "...",
      );

      // 기존 하위 호환성을 유지하기 위한 래핑 객체 구성 (최소 변경 대응)
      const finalAnalysis = {
        suitabilityScore: 50, // 기존 호환용 기본점수
        goodPoints: uiAnalysis.pros || [],
        badPoints: uiAnalysis.cons || [],
        summary: uiAnalysis.summary,
        nutrition: uiAnalysis.nutrition || {},
        servingSize: uiAnalysis.servingSize,
        timingGuide: uiAnalysis.timingGuide,
        foodComponents: uiAnalysis.foodComponents || [],
        recipe: null,
        alternatives: [],
      };

      const interactionAnalysis = {
        interactions: uiAnalysis.interactions || [],
      };

      const foodAnalysis = {
        components: uiAnalysis.foodComponents || [],
        riskFactors: {},
        riskFactorNotes: {},
      };

      // 🆕 점수 통일: Result01 점수가 있으면 사용, 없으면 AI 점수 사용
      const score =
        baseScoreFromResult01 || finalAnalysis.suitabilityScore || 50;
      if (baseScoreFromResult01) {
        console.log(`[점수 통일] Result01 점수 적용: ${score}점`);
      } else {
        console.log(`[점수 생성] AI 분석 점수 사용: ${score}점`);
      }

      const analysis =
        finalAnalysis.summary || `${foodName}에 대한 분석 결과입니다.`;

      // 7단계: 데이터 소스 정리 (사용한 API만 표시)
      const dataSourceSet = new Set<string>(["Gemini AI 분석"]);

      // e약은요 API 성공한 경우만 출처 추가
      if (apiSuccessCount > 0) {
        dataSourceSet.add("식품의약품안전처 e약은요 API");
      }

      // 식품영양성분 API 사용한 경우
      if (nutritionRows && nutritionRows.length > 0) {
        dataSourceSet.add("식품의약품안전처 식품영양성분DB");
      }

      // 건강기능식품 API 사용한 경우
      if (healthFoodRows && healthFoodRows.length > 0) {
        dataSourceSet.add("식품의약품안전처 건강기능식품정보");
      }


      const detailedAnalysis: any = {
        // 새로운 형식: 좋은점, 주의점, 종합분석
        summary: finalAnalysis.summary || analysis, // 미화 종합 분석

        // 기존 호환성 유지 (UI 렌더링용)
        pros: finalAnalysis.goodPoints || [],
        cons: finalAnalysis.badPoints || [],

        // Result2 스크롤 섹션 필수 필드 추가
        // 공공데이터 세부 영양소를 nutrition.details에 병합
        nutrition: (() => {
          const baseNutrition = finalAnalysis.nutrition || {};
          const nutritionItem = nutritionRows?.[0];
          if (nutritionItem) {
            return {
              ...baseNutrition,
              details: {
                calories: parseFloat(nutritionItem.AMT_NUM1) || baseNutrition.calories || 0,
                protein: parseFloat(nutritionItem.AMT_NUM3) || 0,
                fat: parseFloat(nutritionItem.AMT_NUM4) || 0,
                carbs: parseFloat(nutritionItem.AMT_NUM5) || 0,
                sugar: parseFloat(nutritionItem.AMT_NUM6) || 0,
                fiber: parseFloat(nutritionItem.AMT_NUM9) || 0,
                sodium: parseFloat(nutritionItem.AMT_NUM13) || 0,
                potassium: parseFloat(nutritionItem.AMT_NUM17) || 0,
              },
              servingSize: nutritionItem.SERVING_WT || "100g",
              dataSource: "식품영양성분DB",
            };
          }
          return baseNutrition;
        })(),

        // UI 연동 필수 필드 (의약품 상호작용 및 타이밍)
        timingGuide: finalAnalysis.timingGuide || null,
        interactions: interactionAnalysis.interactions || [],

        foodComponents: foodAnalysis.components || [],
        riskFactors: foodAnalysis.riskFactors || {},
        riskFactorNotes: foodAnalysis.riskFactorNotes || {},

        // ❌ publicDatasets 제거 — API 원시 데이터 응답 불포함 (네트워크 낙비 축소)
        dataSources: Array.from(dataSourceSet),

        // 페이지 로드 시간 측정용 (운영환경에서는 응답에서 제외)
        ...(process.env.NODE_ENV !== "production" && {
          apiUsage: {
            eDrugApi: { used: apiSuccessCount, aiReplaced: aiNeededCount },
            nutritionApi: { used: nutritionRows?.length > 0 ? 1 : 0 },
            healthFoodApi: { used: healthFoodRows?.length > 0 ? 1 : 0 },
          },
        }),
      };

      console.log("\n[6단계] 최종 결과 정리 완료");
      console.log("점수:", score);
      // medicalAnalysis 필드 안전 참조
      const drugInteractionCount =
        detailedAnalysis.interactions?.length ||
        0;
      console.log("약물 상호작용:", drugInteractionCount, "개");
      console.log("=== 음식 분석 완료 ===\n");

      // Result02는 히스토리에 저장하지 않음 (캐시만 저장)
      console.log("[Result02] 히스토리 저장 건너뜀 (Result01 레코드만 유지)");

      // ================================================================
      // 캐시 저장: 다음 동일 요청을 위해 Result02 결과 캐싱 (전체 분석)
      // ================================================================
      try {
        await this.supabaseService.saveCachedAnalysis({
          cacheKey,
          foodName,
          score,
          analysis,
          detailedAnalysis,
          diseases,
          medicines: medicineNames,
          analysisMode: "full", // Result02 전체 분석
        });
        console.log("[Cache-Result02] 캐시 저장 완료 (full)");
      } catch (cacheError) {
        console.warn(
          "[Cache-Result02] 캐시 저장 실패 (분석은 성공):",
          cacheError.message,
        );
      }
      // ================================================================

      // 응답 데이터를 camelCase로 변환 (DB 저장 없이 직접 반환)
      const responseData = {
        id: "result02-" + Date.now(), // 임시 ID (히스토리 미저장)
        foodName: foodName,
        imageUrl: null,
        score: score,
        analysis: analysis,
        detailedAnalysis: detailedAnalysis, // 메모리에서만 전달
        createdAt: new Date().toISOString(),
      };

      return {
        success: true,
        data: responseData,
        message: "음식 분석이 완료되었습니다.",
      };
    } catch (error) {
      console.error("텍스트 분석 오류:", error);
      throw new HttpException(
        error.message || "음식 분석 중 오류가 발생했습니다.",
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  // 경량 텍스트 분석: 공공데이터 없이 순수 AI 지식만으로 빠른 분석
  async simpleAnalyzeFoodByText(
    foodName: string,
    diseases: string[] = [],
    deviceId?: string,
    userProfile?: { age?: number; gender?: string },
  ) {
    try {
      // 함수 import (최상단)
      const {
        normalizeFoodName,
        compressAnalysisForResult01,
      } = require("./food-rules");

      console.log("=== 순수 AI 빠른 분석 시작 ===");
      console.log("음식명:", foodName);
      console.log("질병 정보:", diseases);
      if (userProfile && userProfile.age && userProfile.gender) {
        console.log(
          "환자 정보:",
          `${userProfile.age}세, ${
            userProfile.gender === "male" ? "남성" : "여성"
          }`,
        );
      }

      // 기기 ID로 사용자 ID 조회 (없으면 기본값 사용)
      let userId = "00000000-0000-0000-0000-000000000000";
      if (deviceId) {
        const foundUserId =
          await this.usersService.getUserIdByDeviceId(deviceId);
        if (foundUserId) {
          userId = foundUserId;
        } else {
          const newUser =
            await this.usersService.findOrCreateByDeviceId(deviceId);
          userId = newUser.id;
        }
      }

      // 🆕 사용자 복용 약물 목록 조회 (강화 정보 포함)
      const supabase = this.supabaseService.getClient();
      const medicines = await this.supabaseService.getUserMedicines(userId);

      const medicineNames = (medicines || []).map((m: any) => m.name);

      // 🆕 강화 정보 추출 (토큰 절약용)
      const enhancedMedicineInfo = (medicines || [])
        .map((m: any) => {
          try {
            const qrData = m.qr_code_data ? JSON.parse(m.qr_code_data) : {};
            const enhancedInfo = qrData.enhancedInfo;
            if (enhancedInfo) {
              return {
                name: m.name,
                category: enhancedInfo.category,
                foodInteractions: enhancedInfo.foodInteractions,
              };
            }
          } catch (err) {
            console.warn(`[강화정보] ${m.name} 파싱 실패:`, err.message);
          }
          return null;
        })
        .filter(Boolean);

      console.log(
        `[순수AI] 복용 약물: ${medicineNames.length}개, 강화정보: ${enhancedMedicineInfo.length}개`,
      );

      // ================================================================
      // 🆕 계층적 분석 1단계: 규칙 기반 분석 (DB에서 조회)
      // ================================================================
      const normalizedFoodName = normalizeFoodName(foodName);
      console.log(`[정규화] ${foodName} → ${normalizedFoodName}`);

      // DB에서 규칙 조회
      const foodRule =
        await this.supabaseService.getFoodRule(normalizedFoodName);

      if (foodRule) {
        console.log("[계층적 분석] DB 규칙 기반 분석 - AI 호출 생략");

        let finalScore = foodRule.baseScore;
        const warnings: string[] = [];

        // 질병별 점수 조정
        if (foodRule.diseaseAnalysis) {
          for (const disease of diseases) {
            const diseaseData = foodRule.diseaseAnalysis[disease];
            if (diseaseData) {
              finalScore += diseaseData.scoreModifier;
              if (diseaseData.risk !== "safe") {
                warnings.push(`${disease}: ${diseaseData.reason}`);
              }
            }
          }
        }

        // 점수 범위 제한
        finalScore = Math.max(10, Math.min(100, finalScore));

        const analysis =
          warnings.length > 0
            ? `${foodRule.summary}\n⚠️ 주의: ${warnings.join(" / ")}`
            : foodRule.summary;

        // DB 저장
        const result = await this.supabaseService.saveFoodAnalysis({
          foodName: normalizedFoodName,
          score: finalScore,
          analysis,
          diseases,
          userId,
          analysisMode: "quick", // Result01 빠른 분석
        });

        // 🆕 규칙 기반 분석에서도 이미지 처리 (DB 우선 → food_analysis 검색 → YouTube 검색)
        let ruleBasedImageUrl = foodRule.imageUrl || null;
        try {
          if (!ruleBasedImageUrl) {
            // DB에 이미지가 없으면 기존 food_analysis에서 검색
            ruleBasedImageUrl =
              await this.supabaseService.findExistingFoodImage(
                normalizedFoodName,
              );
          }
          if (!ruleBasedImageUrl) {
            // 여전히 없으면 YouTube 검색으로 생성
            console.log("[규칙 기반] YouTube 이미지 검색:", normalizedFoodName);
            const ytResult = await this.imageService.searchYoutubeContent(
              `${normalizedFoodName} 레시피`,
            );
            if (ytResult?.imageUrl) {
              ruleBasedImageUrl = await this.imageService.processAndUploadImage(
                ytResult.imageUrl,
                `rule_${Date.now()}`,
              );
              console.log(
                "[규칙 기반] YouTube 이미지 업로드 완료:",
                ruleBasedImageUrl,
              );
            }
          } else {
            console.log("[규칙 기반] 기존 이미지 사용:", ruleBasedImageUrl);
          }
        } catch (imgErr) {
          console.warn("[규칙 기반] 이미지 처리 실패:", imgErr.message);
        }

        // 🆕 pros/cons 문자열을 배열로 변환하는 헬퍼
        const toArray = (str: string | string[]): string[] => {
          if (Array.isArray(str)) return str;
          if (!str) return [];
          return str
            .split(/[,，]/)
            .map((s) => s.trim())
            .filter(Boolean);
        };

        // 🆕 nutrients 객체를 숫자로 변환 (Result2 호환)
        const parseNutrients = (nutrients: any) => {
          if (!nutrients) return null;
          return {
            calories: parseFloat(nutrients.calories) || 0,
            protein: parseFloat(nutrients.protein) || 0,
            carbs: parseFloat(nutrients.carbs) || 0,
            fat: parseFloat(nutrients.fat) || 0,
            fiber: parseFloat(nutrients.fiber) || 0,
            sodium: parseFloat(nutrients.sodium) || 0,
            potassium: parseFloat(nutrients.potassium) || 0,
            sugar: parseFloat(nutrients.sugar) || 0,
          };
        };

        // 🆕 영양소 기반 위험 요소 자동 생성
        const generateRiskFactors = (nutrients: any) => {
          if (!nutrients) return {};
          const n = parseNutrients(nutrients);
          return {
            highSodium: n.sodium > 400, // 400mg 이상이면 고나트륨
            highSugar: n.sugar > 10, // 10g 이상이면 고당류
            highFat: n.fat > 15, // 15g 이상이면 고지방
            highCalories: n.calories > 300, // 300kcal 이상이면 고칼로리
            highPotassium: n.potassium > 300, // 300mg 이상이면 고칼륨 (신장 주의)
            lowFiber: n.fiber < 1, // 1g 미만이면 저섬유
          };
        };

        const responseData = {
          id: result[0].id,
          foodName: result[0].food_name,
          imageUrl: ruleBasedImageUrl, // 🆕 이미지 URL (DB/검색)
          score: result[0].score,
          analysis: result[0].analysis,
          detailedAnalysis: {
            // 🆕 Result2 호환 필드 (배열)
            goodPoints: toArray(foodRule.pros),
            badPoints: toArray(foodRule.cons),
            pros: toArray(foodRule.pros),
            cons: toArray(foodRule.cons),

            summary: foodRule.summary,
            warnings: warnings, // 이미 배열
            expertAdvice: foodRule.expertAdvice,

            // 🆕 영양 정보 (Result2 NutritionSection 호환)
            nutrition: parseNutrients(foodRule.nutrients),

            // 🆕 1회 제공량 (DB에서 가져오거나 기본값)
            servingSize: foodRule.servingSize || { amount: 100, unit: "g" },

            // 🆕 위험 요소 플래그 (영양소 기반 자동 생성)
            riskFactors: generateRiskFactors(foodRule.nutrients),

            // 🆕 약물 상호작용 (규칙 기반은 AI 보완 시 추가됨)
            medicalAnalysis: {
              drug_food_interactions: [],
            },
            drug_food_interactions: [],

            // 🆕 DB에서 가져온 레시피, 대체음식, 타이밍 가이드
            recipe: foodRule.recipe || null,
            alternatives: foodRule.alternatives || [],
            timingGuide: foodRule.timingGuide || null,

            dataSources: ["규칙 기반 DB"],
            mode: "rule-based",
          },
          createdAt: result[0].created_at,
        };

        console.log("[계층적 분석] 규칙 기반 분석 완료 (AI 미사용)");
        return {
          success: true,
          data: responseData,
          message: "규칙 기반 빠른 분석이 완료되었습니다.",
          ruleBasedAnalysis: true,
        };
      }
      // ================================================================

      // ================================================================
      // 캐시 체크: 동일한 음식+질병+약물 조합이 캐시에 있는지 확인 (Result01 - 빠른분석)
      // ================================================================
      const cacheKey = this.supabaseService.generateCacheKey(
        normalizedFoodName,
        diseases,
        medicineNames,
        "quick",
      );
      console.log(
        `[Cache-Result01] 캐시 키 (quick): ${cacheKey.substring(0, 16)}...`,
      );

      const cachedResult =
        await this.supabaseService.getCachedAnalysis(cacheKey);
      if (cachedResult) {
        console.log(
          `[Cache] ✅ 캐시 히트! 기존 분석 결과 사용 (히트 횟수: ${cachedResult.hit_count})`,
        );

        // 캐시된 결과로 응답 구성 (새로운 food_analysis 레코드 생성)
        const result = await this.supabaseService.saveFoodAnalysis({
          foodName: cachedResult.food_name,
          score: cachedResult.score,
          analysis: cachedResult.analysis,
          diseases,
          userId,
        });

        // 🆕 응답 압축 재사용 적용
        const compressedDetails = compressAnalysisForResult01(
          cachedResult.detailed_analysis,
        );

        // 🆕 캐시 히트 시에도 기존 이미지 URL 조회
        let cachedImageUrl = null;
        try {
          cachedImageUrl = await this.supabaseService.findExistingFoodImage(
            cachedResult.food_name,
          );
          if (cachedImageUrl) {
            console.log("[Cache] 기존 이미지 재활용:", cachedImageUrl);
          }
        } catch (imgErr) {
          console.warn("[Cache] 이미지 조회 실패:", imgErr.message);
        }

        const responseData = {
          id: result[0].id,
          foodName: result[0].food_name,
          imageUrl: cachedImageUrl, // 🆕 이미지 URL 추가
          score: result[0].score,
          analysis: result[0].analysis,
          detailedAnalysis: {
            ...compressedDetails,
            cached: true,
            cacheHitCount: cachedResult.hit_count,
          },
          createdAt: result[0].created_at,
        };

        // 🆕 [Admin] food_cache 채우기 (비동기) - 캐시 히트 시에도 점검
        this._populateFoodCache(cachedResult.food_name).catch((e) =>
          console.warn(
            "[FoodCache] Population failed (from cache):",
            e.message,
          ),
        );

        return {
          success: true,
          data: responseData,
          message: "AI 빠른 분석이 완료되었습니다. (캐시)",
          cached: true,
        };
      }

      console.log("[Cache] 캐시 미스. 새로운 AI 분석 수행...");
      // ================================================================

      // 🆕 질병 강화 정보 조회 (토큰 절약)
      let diseaseEnhancedInfo = [];
      if (diseases.length > 0) {
        try {
          const geminiClient = await this.getGeminiClient();
          diseaseEnhancedInfo =
            await this.supabaseService.getDiseaseEnhancedInfo(
              diseases,
              geminiClient,
            );
          console.log(
            `[질병 강화 정보] ${diseaseEnhancedInfo.length}개 조회됨`,
          );
        } catch (error) {
          console.error("[질병 강화 정보] 조회 실패:", error.message);
        }
      }

      // 🆕 계층적 분석 2단계: Gemini AI로 순수 지식 기반 빠른 분석 (공공데이터 조회 없음!)
      const geminiClient = await this.getGeminiClient();
      const aiAnalysis = await geminiClient.quickAIAnalysis(
        normalizedFoodName, // 🆕 정규화된 음식명 사용
        diseases,
        medicineNames,
        enhancedMedicineInfo.length > 0 ? enhancedMedicineInfo : undefined, // 🆕 약 강화 정보 전달
        diseaseEnhancedInfo.length > 0 ? diseaseEnhancedInfo : undefined, // 🆕 질병 강화 정보 전달
        userProfile, // 🆕 환자 정보 전달
      );
      console.log(
        `[순수AI] Gemini 분석 완료 (약 강화정보: ${enhancedMedicineInfo.length}, 질병 강화정보: ${diseaseEnhancedInfo.length})`,
      );

      const score = aiAnalysis.suitabilityScore || 60;

      // 🆕 위트있는 2-3줄 요약만 사용 (장점/단점 나열 제거)
      const analysis =
        aiAnalysis.briefSummary ||
        `${normalizedFoodName}은(는) 적당량 드시면 괜찮아요! 😊`;

      // 경량 결과 구성 (공공데이터 출처 없음)
      const lightweightDetails = {
        briefSummary: aiAnalysis.briefSummary || analysis,
        // 공공데이터 미사용 표시
        dataSources: ["AI 전문가 분석 (Gemini)"],
        mode: "quick-ai",
      };

      // ================================================================
      // 캐시 저장: 다음 동일 요청을 위해 결과 캐싱
      // ================================================================
      await this.supabaseService.saveCachedAnalysis({
        cacheKey,
        foodName: normalizedFoodName, // 🆕 정규화된 음식명으로 저장
        diseases,
        medicines: medicineNames,
        score,
        analysis,
        detailedAnalysis: lightweightDetails,
        analysisMode: "quick-ai",
      });
      // ================================================================

      // 🆕 텍스트 분석 시 이미지 생성 (UGC 우선 -> Unsplash fallback)
      let imageUrl = null;
      try {
        console.log("[SimpleAnalyze] 이미지 생성 시도:", normalizedFoodName);

        // 1. 기존 DB에서 동일 음식 이미지 검색
        const existingImageUrl =
          await this.supabaseService.findExistingFoodImage(normalizedFoodName);

        if (existingImageUrl) {
          imageUrl = existingImageUrl;
          console.log("[SimpleAnalyze] 기존 이미지 재활용:", imageUrl);
        } else {
          // 2. YouTube 검색 시도 (Unsplash 대체)
          console.log("[SimpleAnalyze] YouTube 검색 시도:", normalizedFoodName);

          const ytResult = await this.imageService.searchYoutubeContent(
            `${normalizedFoodName} 레시피`,
          );

          if (ytResult && ytResult.imageUrl) {
            const safeFileName = `simple_yt_${Date.now()}`;
            imageUrl = await this.imageService.processAndUploadImage(
              ytResult.imageUrl,
              safeFileName,
            );
            console.log(
              "[SimpleAnalyze] YouTube 썸네일 이미지 업로드 완료:",
              imageUrl,
            );
          }
        }
      } catch (imgErr) {
        console.warn("[SimpleAnalyze] 이미지 생성 실패:", imgErr.message);
      }

      // DB 저장 (imageUrl 포함)
      const result = await this.supabaseService.saveFoodAnalysis({
        foodName: normalizedFoodName, // 🆕 정규화된 음식명으로 저장
        imageUrl, // 🆕 이미지 URL 추가
        score,
        analysis,
        diseases,
        userId,
      });

      // 🆕 [Admin] food_cache 채우기 (비동기)
      this._populateFoodCache(normalizedFoodName).catch((e) =>
        console.warn("[FoodCache] Population failed:", e.message),
      );

      // 🆕 응답 압축 재사용 적용
      const compressedDetails = compressAnalysisForResult01(lightweightDetails);

      const responseData = {
        id: result[0].id,
        foodName: result[0].food_name,
        imageUrl: result[0].image_url, // 🆕 이미지 URL 추가
        score: result[0].score,
        analysis: result[0].analysis,
        detailedAnalysis: compressedDetails,
        createdAt: result[0].created_at,
      };

      console.log("=== 순수 AI 빠른 분석 완료 ===");
      return {
        success: true,
        data: responseData,
        message: "AI 빠른 분석이 완료되었습니다.",
      };
    } catch (error) {
      console.error("simpleAnalyzeFoodByText 오류:", error);
      throw new HttpException(
        error.message || "빠른 음식 분석 중 오류가 발생했습니다.",
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  // 이미지 포함 빠른 AI 분석 (공공데이터 없음) - Result01용
  async simpleAnalyzeFood(
    foodName: string,
    image?: Express.Multer.File,
    diseases: string[] = [],
    deviceId?: string,
    userProfile?: { age?: number; gender?: string },
  ) {
    try {
      console.log("=== 이미지 포함 빠른 AI 분석 시작 ===");
      let imageUrl = null;
      let actualFoodName = foodName;

      // 이미지가 있으면 업로드 및 음식명 추출만
      if (image) {
        try {
          const fileExtension = image.originalname.split(".").pop() || "jpg";
          const safeFileName = `${Date.now()}-${Math.random()
            .toString(36)
            .substring(7)}.${fileExtension}`;
          const uploadResult = await this.supabaseService.uploadImage(
            image.buffer,
            safeFileName,
          );
          imageUrl = uploadResult.publicUrl;
          console.log("[simpleAnalyze] 이미지 업로드 성공:", imageUrl);

          // AI로 음식명만 추출 (빠르게)
          const imageBase64 = image.buffer.toString("base64");
          const geminiClient = await this.getGeminiClient();
          const visionResult =
            await geminiClient.analyzeImageForFood(imageBase64);

          if (!visionResult.isValid) {
            throw new HttpException(
              visionResult.rejectReason ||
                "촬영하신 이미지가 음식이나, 약품, 건강보조제가 아닙니다.",
              HttpStatus.BAD_REQUEST,
            );
          }

          // foodName이 비어있으면 AI 추출 사용, 아니면 사용자 입력 우선
          if (!foodName || foodName.trim() === "") {
            actualFoodName = visionResult.itemName;
          }
          console.log("[simpleAnalyze] 최종 음식명:", actualFoodName);
        } catch (uploadError) {
          if (uploadError instanceof HttpException) {
            throw uploadError;
          }
          console.warn(
            "[simpleAnalyze] 이미지 처리 실패 (계속 진행):",
            uploadError.message,
          );
        }
      }

      console.log("[simpleAnalyze] 음식명:", actualFoodName);
      console.log("[simpleAnalyze] 질병:", diseases);

      // 기기 ID로 사용자 ID 조회 (없으면 기본값 사용)
      let userId = "00000000-0000-0000-0000-000000000000";
      if (deviceId) {
        const foundUserId =
          await this.usersService.getUserIdByDeviceId(deviceId);
        if (foundUserId) {
          userId = foundUserId;
        } else {
          const newUser =
            await this.usersService.findOrCreateByDeviceId(deviceId);
          userId = newUser.id;
        }
      }
      const supabase = this.supabaseService.getClient();
      const medicines = await this.supabaseService.getUserMedicines(userId);

      const medicineNames = (medicines || []).map((m: any) => m.name);

      // 🆕 강화 정보 추출 (토큰 절약용)
      const enhancedMedicineInfo = (medicines || [])
        .map((m: any) => {
          try {
            const qrData = m.qr_code_data ? JSON.parse(m.qr_code_data) : {};
            const enhancedInfo = qrData.enhancedInfo;
            if (enhancedInfo) {
              return {
                name: m.name,
                category: enhancedInfo.category,
                foodInteractions: enhancedInfo.foodInteractions,
              };
            }
          } catch (err) {
            console.warn(`[강화정보] ${m.name} 파싱 실패:`, err.message);
          }
          return null;
        })
        .filter(Boolean);

      console.log(
        `[simpleAnalyze] 복용 약물: ${medicineNames.length}개, 강화정보: ${enhancedMedicineInfo.length}개`,
      );

      // ================================================================
      // 캐시 체크: 동일한 음식+질병+약물 조합이 캐시에 있는지 확인
      // ================================================================
      const cacheKey = this.supabaseService.generateCacheKey(
        actualFoodName,
        diseases,
        medicineNames,
      );
      console.log(`[Cache] 캐시 키: ${cacheKey.substring(0, 16)}...`);

      const cachedResult =
        await this.supabaseService.getCachedAnalysis(cacheKey);
      if (cachedResult) {
        console.log(
          `[Cache] ✅ 캐시 히트! 기존 분석 결과 사용 (히트 횟수: ${cachedResult.hit_count})`,
        );

        // 캐시된 결과로 응답 구성 (새로운 food_analysis 레코드 생성)
        const result = await this.supabaseService.saveFoodAnalysis({
          foodName: cachedResult.food_name,
          imageUrl,
          score: cachedResult.score,
          analysis: cachedResult.analysis,
          diseases,
          userId,
        });

        const responseData = {
          id: result[0].id,
          foodName: result[0].food_name,
          imageUrl: result[0].image_url,
          score: result[0].score,
          analysis: result[0].analysis,
          detailedAnalysis: {
            ...cachedResult.detailed_analysis,
            cached: true,
            cacheHitCount: cachedResult.hit_count,
          },
          createdAt: result[0].created_at,
        };

        // 🆕 [Admin] food_cache 채우기 (비동기) - 캐시 히트 시에도 점검
        this._populateFoodCache(cachedResult.food_name).catch((e) =>
          console.warn(
            "[FoodCache] Population failed (from cache):",
            e.message,
          ),
        );

        return {
          success: true,
          data: responseData,
          message: "AI 빠른 분석이 완료되었습니다. (캐시)",
          cached: true,
        };
      }

      console.log("[Cache] 캐시 미스. 새로운 AI 분석 수행...");
      // ================================================================

      // 🆕 질병 강화 정보 조회 (토큰 절약)
      let diseaseEnhancedInfo = [];
      if (diseases.length > 0) {
        try {
          const geminiClient = await this.getGeminiClient();
          diseaseEnhancedInfo =
            await this.supabaseService.getDiseaseEnhancedInfo(
              diseases,
              geminiClient,
            );
          console.log(
            `[질병 강화 정보] ${diseaseEnhancedInfo.length}개 조회됨`,
          );
        } catch (error) {
          console.error("[질병 강화 정보] 조회 실패:", error.message);
        }
      }

      // 순수 AI 분석 (공공데이터 조회 없음!)
      const geminiClient = await this.getGeminiClient();
      const aiAnalysis = await geminiClient.quickAIAnalysis(
        actualFoodName,
        diseases,
        medicineNames,
        undefined, // enhancedMedicineInfo는 이미 위에서 정의됨
        diseaseEnhancedInfo.length > 0 ? diseaseEnhancedInfo : undefined,
        userProfile, // 🆕 환자 정보 전달
      );
      console.log(
        `[simpleAnalyze] AI 분석 완료 (질병 강화정보: ${diseaseEnhancedInfo.length})`,
      );

      const score = aiAnalysis.suitabilityScore || 60;

      // 🆕 quickAIAnalysis는 briefSummary만 반환하므로 이를 사용
      // (simpleAnalyzeFoodByText와 동일한 방식)
      const analysis =
        aiAnalysis.briefSummary ||
        `${actualFoodName}은(는) 적당량 드시면 괜찮아요! 😊`;

      // 경량 결과 구성 (quickAIAnalysis 반환값에 맞춤)
      const lightweightDetails = {
        briefSummary: aiAnalysis.briefSummary || analysis,
        // 공공데이터 미사용 표시
        dataSources: ["AI 전문가 분석 (Gemini)"],
        mode: "quick-ai",
      };

      // ================================================================
      // 캐시 저장: 다음 동일 요청을 위해 결과 캐싱
      // ================================================================
      await this.supabaseService.saveCachedAnalysis({
        cacheKey,
        foodName: actualFoodName,
        diseases,
        medicines: medicineNames,
        score,
        analysis,
        detailedAnalysis: lightweightDetails,
        analysisMode: "quick-ai",
      });
      // ================================================================

      // DB 저장
      const result = await this.supabaseService.saveFoodAnalysis({
        foodName: actualFoodName,
        imageUrl,
        score,
        analysis,
        diseases,
        userId,
      });

      // 🆕 [Admin] food_cache 채우기 (비동기)
      this._populateFoodCache(actualFoodName).catch((e) =>
        console.warn("[FoodCache] Population failed:", e.message),
      );

      const responseData = {
        id: result[0].id,
        foodName: result[0].food_name,
        imageUrl: result[0].image_url,
        score: result[0].score,
        analysis: result[0].analysis,
        detailedAnalysis: lightweightDetails,
        createdAt: result[0].created_at,
      };

      console.log("=== 이미지 포함 빠른 AI 분석 완료 ===");
      return {
        success: true,
        data: responseData,
        message: "AI 빠른 분석이 완료되었습니다.",
      };
    } catch (error) {
      console.error("simpleAnalyzeFood 오류:", error);
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        error.message || "빠른 음식 분석 중 오류가 발생했습니다.",
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async getFoodAnalysis(id: string) {
    const data = await this.supabaseService.getFoodAnalysis(id);

    // detailedAnalysis가 문자열이면 JSON 파싱
    if (
      data &&
      data.detailed_analysis &&
      typeof data.detailed_analysis === "string"
    ) {
      try {
        data.detailed_analysis = JSON.parse(data.detailed_analysis);
      } catch (e) {
        console.warn("detailedAnalysis 파싱 실패:", e.message);
      }
    }

    return {
      success: true,
      data: {
        id: data.id,
        foodName: data.food_name,
        imageUrl: data.image_url,
        score: data.score,
        analysis: data.analysis,
        detailedAnalysis: data.detailed_analysis,
        createdAt: data.created_at,
        analysisMode: data.analysis_mode || "full",
      },
    };
  }

  async quickAnalyzeImage(imageBase64: string) {
    try {
      console.log("빠른 이미지 분석 시작...");

      // Gemini Vision API로 음식명만 추출
      const { GeminiClient } = await import("../ai/utils/gemini.client");
      const geminiApiKey = process.env.GEMINI_API_KEY;

      if (!geminiApiKey) {
        throw new HttpException(
          "GEMINI_API_KEY가 설정되지 않았습니다.",
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const geminiClient = new GeminiClient(geminiApiKey);
      const visionResult = await geminiClient.analyzeImageForFood(imageBase64);

      console.log("빠른 분석 결과:", visionResult);

      if (!visionResult.isValid) {
        return {
          success: false,
          foodName: null,
          message: visionResult.rejectReason,
        };
      }

      return {
        success: true,
        foodName: visionResult.itemName,
        category: visionResult.category,
        confidence: visionResult.confidence,
      };
    } catch (error) {
      console.error("빠른 분석 오류:", error);
      throw new HttpException(
        error.message || "이미지 분석 중 오류가 발생했습니다.",
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  // ============================================
  // 🆕 스트리밍 분석 (SSE) - 단계별 실시간 응답
  // ============================================
  async analyzeFoodByTextStream(
    foodName: string,
    diseases: string[] = [],
    deviceId: string,
    sendEvent: (event: string, data: any) => void,
    userProfile?: { age?: number; gender?: string },
  ) {
    try {
      console.log("=== 스트리밍 분석 시작 ===");
      console.log("음식명:", foodName);
      console.log("질병 정보:", diseases);

      // 0단계: 시작 알림 (5단계로 축소)
      sendEvent("start", {
        foodName,
        message: "AI 분석을 시작합니다...",
        stages: [
          "데이터 수집",
          "음식 분석",
          "약물 상호작용",
          "종합 평가",
          "완료",
        ],
      });

      // 1단계: 데이터 수집 (DB + 사용자 + 약물 통합)
      sendEvent("stage", {
        stage: 1,
        name: "데이터 수집",
        status: "loading",
        message: "음식 DB, 사용자 정보, 약물 정보를 수집하고 있어요...",
      });

      const { normalizeFoodName } = require("./food-rules");
      const normalizedFoodName = normalizeFoodName(foodName);
      const foodRule =
        await this.supabaseService.getFoodRule(normalizedFoodName);

      let userId = "00000000-0000-0000-0000-000000000000";
      console.log("[Stream] Device ID:", deviceId);
      if (deviceId) {
        const foundUserId =
          await this.usersService.getUserIdByDeviceId(deviceId);
        console.log("[Stream] User ID:", foundUserId);
        if (foundUserId) {
          userId = foundUserId;
        }
      }

      const supabase = this.supabaseService.getClient();

      // 🆕 프로필 정보 조회 (userProfile로 전달되지 않은 경우 DB에서 조회)
      let profileInfo = userProfile;
      if (!profileInfo && userId !== "00000000-0000-0000-0000-000000000000") {
        console.log("[Stream] 프로필 조회 시작 - User ID:", userId);
        const { data: profile } = await supabase
          .from("users")
          .select("age, gender")
          .eq("id", userId)
          .single();

        if (profile) {
          profileInfo = { age: profile.age, gender: profile.gender };
          console.log("[Stream] 프로필 조회 완료:", profileInfo);
        }
      } else if (profileInfo) {
        console.log("[Stream] 프로필 정보 (파라미터):", profileInfo);
      }

      console.log("[Stream] 약물 조회 시작 - User ID:", userId);
      const medicines = await this.supabaseService.getUserMedicines(userId);
      const medicineError = null; // 호환성 유지
      console.log("[Stream] 조회된 약물:", medicines?.length || 0, "개");
      if (medicines && medicines.length > 0) {
        console.log(
          "[Stream] 약물 목록:",
          medicines.map((m) => m.name),
        );
      }

      const medicineNames = medicines?.map((m) => m.name) || [];

      // 🆕 [히스토리 우선] 동일 사용자, 동일 음식, 상세분석(full)인 내역이 최근(예: 30일 이내)에 있으면 불러오기
      if (userId !== "00000000-0000-0000-0000-000000000000") {
        const { data: recentHistory } = await supabase
          .from("food_analysis")
          .select("detailed_analysis_json, detailed_analysis, analysis, score, image_url, id")
          .eq("food_name", normalizedFoodName)
          .eq("user_id", userId)
          .is("analysis_mode", null) // 상세분석은 보통 analysis_mode가 null 이거나 full
          .gte("created_at", new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        // analysis_mode 추가 확인
        const { data: recentHistoryFull } = await supabase
          .from("food_analysis")
          .select("detailed_analysis_json, detailed_analysis, analysis, score, image_url, id")
          .eq("food_name", normalizedFoodName)
          .eq("user_id", userId)
          .eq("analysis_mode", "full")
          .gte("created_at", new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        const targetHistory = recentHistoryFull || recentHistory;

        let parsedDetailedAnalysis = null;
        if (targetHistory) {
          try {
            if (targetHistory.detailed_analysis_json) {
              parsedDetailedAnalysis = typeof targetHistory.detailed_analysis_json === "string" 
                ? JSON.parse(targetHistory.detailed_analysis_json) 
                : targetHistory.detailed_analysis_json;
            } else if (targetHistory.detailed_analysis) {
              parsedDetailedAnalysis = typeof targetHistory.detailed_analysis === "string"
                ? JSON.parse(targetHistory.detailed_analysis)
                : targetHistory.detailed_analysis;
            }
          } catch (e) {
            console.warn("히스토리 상세분석 파싱 실패");
          }
        }

        if (parsedDetailedAnalysis && parsedDetailedAnalysis.nutrition) {
          console.log(`[Stream] 🙋 사용자 히스토리 적중! 즉시 결과를 반환합니다. (음식: ${normalizedFoodName})`);
          
          sendEvent("stage", {
            stage: 5,
            name: "완료",
            status: "complete",
            message: "이전 분석 결과를 불러왔습니다",
          });

          // partial 데이터 전송
          sendEvent("partial", {
            type: "pros_cons",
            data: {
              pros: parsedDetailedAnalysis.pros || parsedDetailedAnalysis.goodPoints || [],
              cons: parsedDetailedAnalysis.cons || parsedDetailedAnalysis.badPoints || [],
            },
          });
          sendEvent("partial", {
            type: "nutrition",
            data: {
              nutrition: parsedDetailedAnalysis.nutrition,
              riskFactors: parsedDetailedAnalysis.riskFactors || {},
            },
          });
          if (parsedDetailedAnalysis.medicalAnalysis || parsedDetailedAnalysis.interactions) {
            sendEvent("partial", {
              type: "interactions",
              data: {
                drug_food_interactions: parsedDetailedAnalysis.medicalAnalysis?.drug_food_interactions 
                  || parsedDetailedAnalysis.interactions 
                  || [],
              },
            });
          }
          sendEvent("partial", {
            type: "recipe",
            data: {
              recipe: parsedDetailedAnalysis.recipe || null,
              alternatives: parsedDetailedAnalysis.alternatives || [],
            },
          });
          sendEvent("partial", {
            type: "summary",
            data: {
              summary: targetHistory.analysis || parsedDetailedAnalysis.summary,
              expertAdvice: parsedDetailedAnalysis.expertAdvice || parsedDetailedAnalysis.summary,
            },
          });

          sendEvent("result", {
            success: true,
            data: {
              id: targetHistory.id,
              foodName: normalizedFoodName,
              imageUrl: targetHistory.image_url,
              score: targetHistory.score || 75,
              analysis: targetHistory.analysis,
              detailedAnalysis: parsedDetailedAnalysis,
              createdAt: new Date().toISOString(),
            },
          });

          console.log("=== 스트리밍 분석 사용자 히스토리로 조기 완료 ===");
          return;
        }
      }

      // 🆕 [데이터 고속도로] 모든 조건(음식+질병+약물+나이/성별)이 완벽히 일치하는 전체 캐시 먼저 확인
      // 여기서 foodName 대신 normalizedFoodName 사용
      const fullCacheKey = this.supabaseService.generateCacheKey(
        normalizedFoodName,
        diseases,
        medicineNames,
        "full",
      );

      const { data: fullCachedData } = await supabase
        .from("cached_analysis")
        .select("detailed_analysis, analysis")
        .eq("cache_key", fullCacheKey)
        .eq("analysis_mode", "full")
        .gte(
          "created_at",
          new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(),
        ) // 90일 이내인 경우만
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (fullCachedData) {
        console.log(
          `[Stream] 완벽 일치 캐시 적중! 즉시 결과를 반환합니다. (키: ${fullCacheKey.substring(
            0,
            8,
          )}...)`,
        );
        const detailedAnalysis = fullCachedData.detailed_analysis;

        // 즉시 완료 단계로 건너뛰기
        sendEvent("stage", {
          stage: 5,
          name: "완료",
          status: "complete",
          message: "최근 분석한 결과를 찾았습니다 (분석 생략)",
        });

        // 🆕 UI를 즉시 그리기 위해 partial 데이터들을 명시적으로 보냄 (분석 로직과 동일 순서)
        // 1. 장단점
        sendEvent("partial", {
          type: "pros_cons",
          data: {
            pros: detailedAnalysis.pros || detailedAnalysis.goodPoints || [],
            cons: detailedAnalysis.cons || detailedAnalysis.badPoints || [],
          },
        });
        // 2. 영양 정보
        if (detailedAnalysis.nutrition) {
          sendEvent("partial", {
            type: "nutrition",
            data: {
              nutrition: detailedAnalysis.nutrition,
              riskFactors: detailedAnalysis.riskFactors || {},
            },
          });
        }
        // 3. 약물 상호작용
        if (detailedAnalysis.medicalAnalysis || detailedAnalysis.interactions) {
          sendEvent("partial", {
            type: "interactions",
            data: {
              drug_food_interactions:
                detailedAnalysis.medicalAnalysis?.drug_food_interactions || detailedAnalysis.interactions || [],
            },
          });
        }
        // 4. 레시피 및 대안
        sendEvent("partial", {
          type: "recipe",
          data: {
            recipe: detailedAnalysis.recipe || null,
            alternatives: detailedAnalysis.alternatives || [],
          },
        });
        // 5. 종합 요약
        sendEvent("partial", {
          type: "summary",
          data: {
            summary: fullCachedData.analysis || detailedAnalysis.summary,
            expertAdvice:
              detailedAnalysis.expertAdvice || detailedAnalysis.summary,
          },
        });

        // 최종 결과 전송
        sendEvent("result", {
          success: true,
          data: {
            id: "full-cache-" + Date.now(),
            foodName: normalizedFoodName,
            score: detailedAnalysis.score || 75,
            analysis: fullCachedData.analysis,
            detailedAnalysis,
            createdAt: new Date().toISOString(),
          },
        });

        console.log("=== 스트리밍 분석 캐시로 조기 완료 ===");
        return;
      }

      sendEvent("stage", {
        stage: 2,
        name: "준비",
        status: "complete",
        message: profileInfo
          ? `${profileInfo.age}세 ${
              profileInfo.gender === "male" ? "남성" : "여성"
            } 사용자 정보 확인`
          : `사용자 정보 확인 완료`,
        data: {
          medicineCount: medicineNames.length,
          age: profileInfo?.age,
          gender: profileInfo?.gender,
        },
      });

      // 🆕 Phase 2: food_rules 적중 시 약물 상호작용 + 맞춤형 조리법 분석
      // (약물 유무와 관계없이 DB 데이터가 있으면 우선 사용)
      if (foodRule) {
        console.log(
          "[Stream] food_rules + 약물 → 상호작용 + 맞춤형 조리법 분석",
        );

        // 약물 상세 정보 준비 (캐시된 qr_code_data 활용)
        const drugDetails = (medicines || []).map((medicine) => {
          let qrData: any = {};
          let aiAnalyzedInfo: any = null;
          let publicData: any = null;

          try {
            if (medicine.qr_code_data) {
              qrData =
                typeof medicine.qr_code_data === "string"
                  ? JSON.parse(medicine.qr_code_data)
                  : medicine.qr_code_data;

              aiAnalyzedInfo = qrData.aiAnalyzedInfo || null;
              publicData = {
                itemSeq: qrData.itemSeq,
                itemName: medicine.name,
                entpName: medicine.drug_class || qrData.entpName,
                efcyQesitm: qrData.efcyQesitm,
                useMethodQesitm: qrData.useMethodQesitm,
                atpnWarnQesitm: qrData.atpnWarnQesitm,
                atpnQesitm: qrData.atpnQesitm,
                intrcQesitm: qrData.intrcQesitm,
                seQesitm: qrData.seQesitm,
              };
            }
          } catch (parseError) {
            console.warn(`[약물 정보] ${medicine.name} 파싱 실패`);
          }

          return {
            name: medicine.name,
            userMedicineId: medicine.id,
            analyzedInfo: aiAnalyzedInfo,
            publicData: publicData,
            enhancedInfo: qrData.enhancedInfo || null,
          };
        });

        // 2단계: 음식 분석 (food_rules 사용으로 생략)
        sendEvent("stage", {
          stage: 2,
          name: "음식 분석",
          status: "complete",
          message: `DB 데이터 사용 (토큰 절약)`,
        });

        // 🆕 partial 이벤트: 장단점 데이터 즉시 전송 (순차적 렌더링)
        sendEvent("partial", {
          type: "pros_cons",
          data: {
            pros:
              foodRule.pros?.split?.("\n").filter((p: string) => p.trim()) ||
              [],
            cons:
              foodRule.cons?.split?.("\n").filter((c: string) => c.trim()) ||
              [],
          },
        });

        // 🆕 Phase 4: 개인화 분석 (권장량, 타이밍, 상호작용)
        let personalAnalysis: any = null;
        let geminiClient: any = null;

        try {
          geminiClient = await this.getGeminiClient();
          personalAnalysis = await geminiClient.personalizeAnalysis({
            foodName,
            baseData: {
              nutrition: {
                ...foodRule.nutrients,
                servingSize: foodRule.servingSize || "100g",
              },
              recipe: foodRule.recipe,
              alternatives: foodRule.alternatives || [],
              timing_guide: foodRule.timing_guide,
            },
            userProfile: profileInfo,
            medicines: medicineNames,
            diseases,
          });
        } catch (err) {
          console.warn(
            "[개인화 분석] 실패, 룰베이스 로직으로 대체:",
            err.message,
          );

          // 🆕 AI 분석 실패 시 룰베이스 계산 시도 (항상 개인화 권장량 제공)
          if (geminiClient) {
            try {
              const basePortion = geminiClient.calculateBasePortion(
                profileInfo,
                foodRule.nutrients,
                diseases,
                foodName,
              );

              personalAnalysis = {
                portion: basePortion,
                interactions: [], // 약물 상호작용은 AI 의존적이므로 빈 배열
                timing: {
                  bestTime: foodRule.timing_guide?.bestTime || "점심",
                  avoidTime: foodRule.timing_guide?.avoidTime || "취침 전",
                  medicineGap: "해당 없음",
                  reason: "기본 가이드",
                },
              };
              console.log(
                "[개인화 분석] 룰베이스 대체 성공:",
                basePortion.recommended,
              );
            } catch (fallbackErr) {
              console.error(
                "[개인화 분석] 룰베이스 대체 실패:",
                fallbackErr.message,
              );
            }
          }
        }

        // 🆕 partial 이벤트: 영양 정보 전송 (개인화된 권장량 포함)
        if (foodRule.nutrients) {
          // 서빙 사이즈 파싱 - 음식 유형별 단위 사용
          const servingStr =
            personalAnalysis?.portion?.recommended ||
            foodRule.servingSize ||
            inferServingSize(foodName); // 🆕 음식 유형별 단위 적용
          const servingObj = parseServingSize(servingStr);

          // 🆕 사용자 질병에 해당하는 disease_analysis 추출
          const userDiseaseAnalysis: Record<string, any> = {};
          if (foodRule.diseaseAnalysis && diseases.length > 0) {
            for (const disease of diseases) {
              if (foodRule.diseaseAnalysis[disease]) {
                userDiseaseAnalysis[disease] =
                  foodRule.diseaseAnalysis[disease];
              }
            }
          }

          const currentRiskFactors = {
            highSodium: parseFloat(foodRule.nutrients?.sodium) > 400,
            highSugar: parseFloat(foodRule.nutrients?.sugar) > 10,
            highFat: parseFloat(foodRule.nutrients?.fat) > 15,
            highCalories: parseFloat(foodRule.nutrients?.calories) > 300,
            caffeine: foodName.includes("커피") || foodName.includes("콜라"),
          };

          sendEvent("partial", {
            type: "nutrition",
            data: {
              nutrition: {
                calories: parseFloat(foodRule.nutrients?.calories) || 0,
                protein: parseFloat(foodRule.nutrients?.protein) || 0,
                carbs: parseFloat(foodRule.nutrients?.carbs) || 0,
                fat: parseFloat(foodRule.nutrients?.fat) || 0,
                sodium: parseFloat(foodRule.nutrients?.sodium) || 0,
                sugar: parseFloat(foodRule.nutrients?.sugar) || 0,
                fiber: parseFloat(foodRule.nutrients?.fiber) || 0,
                potassium: parseFloat(foodRule.nutrients?.potassium) || 0,
                servingSize: servingStr, // "150g" 형태
                dataSource: "food_rules DB",
              },
              // 🆕 프론트엔드 계산 편의를 위해 최상위 servingSize 객체 보냄
              servingSize: servingObj,
              riskFactors: currentRiskFactors,
              // 🆕 질병별 맞춤 분석 정보
              diseaseAnalysis: userDiseaseAnalysis,
              // 🆕 개인화 분석 결과 (권장량, 이유)
              personalAdvice: personalAnalysis?.portion
                ? {
                    type: "portion",
                    message: personalAnalysis.portion.reason,
                    recommendation: personalAnalysis.portion.recommended,
                  }
                : null,
            },
          });
        }

        // 3단계: 약물 상호작용 분석 (기존 AI 로직 복구)
        sendEvent("stage", {
          stage: 3,
          name: "약물 상호작용",
          status: "loading",
          message: "AI가 약물과의 상호작용을 분석하고 있어요...",
        });

        // 🆕 기존 AI 약물 상호작용 분석 호출 (drugDetails는 위에서 이미 준비됨)
        let interactionAnalysis: any = { interactions: [] };

        if (medicines && medicines.length > 0) {
          try {
            const geminiClientForDrugs = await this.getGeminiClient();
            const foodComponents = foodRule.nutrients?.components || [];
            interactionAnalysis =
              await geminiClientForDrugs.analyzeDrugFoodInteractions(
                foodName,
                { components: foodComponents, riskFactors: {} },
                drugDetails,
                diseases,
                profileInfo,
              );
          } catch (err) {
            console.warn("[약물 상호작용] 분석 실패:", err.message);
          }
        }

        const interactions = interactionAnalysis.interactions || [];
        const dangerCount = interactions.filter(
          (i: any) => i.risk_level === "danger",
        ).length;
        const cautionCount = interactions.filter(
          (i: any) => i.risk_level === "caution",
        ).length;

        sendEvent("stage", {
          stage: 3,
          name: "약물 상호작용",
          status: "complete",
          message:
            dangerCount > 0
              ? `⛔ 주의 필요 ${dangerCount}건`
              : cautionCount > 0
                ? `⚠️ 참고 사항 ${cautionCount}건`
                : "✅ 상호작용 없음",
          preview: interactions
            .filter((i: any) => i.risk_level !== "safe")
            .slice(0, 2)
            .map((i: any) => ({
              name: i.medicine_name,
              risk: i.risk_level,
              icon: i.risk_level === "danger" ? "⛔" : "⚠️",
            })),
        });

        sendEvent("partial", {
          type: "drug_interactions",
          data: {
            interactions: interactions,
          },
        });

        // 4단계: 종합 평가
        sendEvent("stage", {
          stage: 4,
          name: "종합 평가",
          status: "loading",
          message: "맞춤형 섭취 가이드를 생성하고 있어요...",
        });

        const finalResult = {
          foodName: normalizedFoodName,
          imageUrl: foodRule.imageUrl || null,
          score: foodRule.baseScore,
          summary: foodRule.summary,
          pros: foodRule.pros.split("\n").filter((p: string) => p.trim()),
          cons: foodRule.cons.split("\n").filter((c: string) => c.trim()),
          interactions,
        };

        sendEvent("stage", {
          stage: 4,
          name: "종합 평가",
          status: "complete",
          message: `분석 완료`,
        });

        // timing_guide만 별도 partial로 전송
        const timingGuideData = personalAnalysis?.timing
          ? {
              bestTime: personalAnalysis.timing.bestTime,
              avoidTime: personalAnalysis.timing.avoidTime,
              reason: personalAnalysis.timing.reason,
            }
          : foodRule.timingGuide || null;
        if (timingGuideData) {
          sendEvent("partial", {
            type: "timing_guide",
            data: { timing_guide: timingGuideData },
          });
        }

        // 🆕 partial 이벤트: 종합 요약 전송
        sendEvent("partial", {
          type: "summary",
          data: {
            summary: foodRule.summary,
            expertAdvice: foodRule.expertAdvice || "",
          },
        });

        sendEvent("stage", {
          stage: 5,
          name: "완료",
          status: "complete",
          message: "✅ 분석 완료!",
        });

        // 🆕 [데이터 보정] food_rules는 nutrition 정보가 이미 있으므로 detailedAnalysis 보완
        const ruleDetailedAnalysis = {
          nutrition: {
            ...foodRule.nutrients,
            servingSize: foodRule.servingSize || inferServingSize(foodName),
            dataSource: "food_rules DB",
          },
          pros: finalResult.pros,
          cons: finalResult.cons,
          interactions: interactions,
          summary: finalResult.summary,
        };

        const finalPayload = {
          success: true,
          data: {
            id: "rule-" + Date.now(),
            ...finalResult,
            createdAt: new Date().toISOString(),
            detailedAnalysis: ruleDetailedAnalysis,
          },
        };

        // 🆕 분석 결과 DB에 최종 저장 (히스토리에 남김)
        try {
          const savedResult = await this.supabaseService.saveFoodAnalysis({
            foodName: normalizedFoodName,
            score: finalResult.score,
            analysis: finalResult.summary || "",
            diseases,
            userId,
            imageUrl: finalResult.imageUrl,
            detailedAnalysis: JSON.stringify(ruleDetailedAnalysis),
          });
          if (savedResult && savedResult.length > 0) {
            finalPayload.data.id = savedResult[0].id;
          }
        } catch (saveErr) {
          console.warn(
            "[Stream-Rule] 최종 결과 DB 저장 실패:",
            saveErr.message,
          );
        }

        sendEvent("result", finalPayload);

        console.log(
          "[Stream] food_rules + 맞춤형 조리법 완료 (토큰 절약 + 사용자 맞춤)",
        );
        return;
      }

      // ========== 2단계: 음식 분석 ==========
      sendEvent("stage", {
        stage: 2,
        name: "음식 분석",
        status: "loading",
        message: "AI가 음식 성분과 영양소를 분석하고 있어요...",
      });

      const drugDetails = (medicines || []).map((medicine) => {
        // qr_code_data 파싱
        let qrData: any = {};
        let aiAnalyzedInfo: any = null;
        let publicData: any = null;

        try {
          if (medicine.qr_code_data) {
            qrData =
              typeof medicine.qr_code_data === "string"
                ? JSON.parse(medicine.qr_code_data)
                : medicine.qr_code_data;

            // 등록 시 저장된 AI 분석 정보 추출
            aiAnalyzedInfo = qrData.aiAnalyzedInfo || null;

            // 공공데이터 정보 추출 (qr_code_data에서 가져옴)
            publicData = {
              itemSeq: qrData.itemSeq,
              itemName: medicine.name,
              entpName: medicine.drug_class || qrData.entpName,
              efcyQesitm: qrData.efcyQesitm,
              useMethodQesitm: qrData.useMethodQesitm,
              atpnWarnQesitm: qrData.atpnWarnQesitm,
              atpnQesitm: qrData.atpnQesitm,
              intrcQesitm: qrData.intrcQesitm,
              seQesitm: qrData.seQesitm,
              depositMethodQesitm: qrData.depositMethodQesitm,
            };
          }
        } catch (parseError) {
          console.warn(
            `[약물 정보] ${medicine.name} qr_code_data 파싱 실패:`,
            parseError.message,
          );
        }

        // 데이터 소스 판단
        let dataSource = "DB캐시없음";
        if (aiAnalyzedInfo) {
          dataSource = "DB캐시(AI분석)";
        } else if (publicData?.efcyQesitm || publicData?.itemSeq) {
          dataSource = "DB캐시(공공데이터)";
        }

        return {
          name: medicine.name,
          userMedicineId: medicine.id,
          analyzedInfo: aiAnalyzedInfo,
          publicData: publicData,
          enhancedInfo: qrData.enhancedInfo || null,
          dataSource,
        };
      });

      let nutritionRows = [];
      let healthFoodRows = [];
      let publicDataFailed = false;

      try {
        [nutritionRows, healthFoodRows] = await Promise.all([
          this.externalApiClient.getFoodNutritionPublicData({
            foodName,
            numOfRows: 5,
          }),
          this.externalApiClient.getHealthFunctionalFoodList({
            productName: foodName,
            numOfRows: 5,
          }),
        ]);
      } catch (apiError) {
        console.warn("[보강 데이터] API 조회 실패:", apiError.message);
        publicDataFailed = true;
      }

      const needAINutritionData = !nutritionRows || nutritionRows.length === 0;

      const supplementalPublicData = {
        nutrition: {
          source:
            nutritionRows?.length > 0
              ? "식품의약품안전처 식품영양성분DB"
              : "AI 지식 기반",
          items: nutritionRows || [],
          needAIFallback: needAINutritionData,
        },
        healthFunctionalFoods: {
          source:
            healthFoodRows?.length > 0
              ? "식품의약품안전처 건강기능식품정보"
              : "AI 지식 기반",
          items: healthFoodRows || [],
        },
        diseaseInfo: { source: "AI 지식 기반", items: [] },
        publicDataFailed,
      };

      // AI 성분 분석
      const geminiClient = await this.getGeminiClient();
      const foodAnalysis = await geminiClient.analyzeFoodComponents(
        foodName,
        diseases,
        supplementalPublicData,
        profileInfo,
      );

      // 2단계 완료: 음식 성분 분석 완료
      sendEvent("stage", {
        stage: 2,
        name: "음식 분석",
        status: "complete",
        message: "음식 성분 분석 완료",
        data: {
          components: foodAnalysis.components?.slice(0, 5) || [],
          riskFactors: Object.keys(foodAnalysis.riskFactors || {}).filter(
            (k) => foodAnalysis.riskFactors[k],
          ),
        },
      });

      // 🆕 일부 분석 데이터 미리 전송 (성분 정보)
      sendEvent("partial", {
        type: "components",
        data: {
          foodComponents: foodAnalysis.components || [],
          riskFactors: foodAnalysis.riskFactors || {},
          riskFactorNotes: foodAnalysis.riskFactorNotes || {},
        },
      });

      // ========== 3단계: 약물 상호작용 ==========
      sendEvent("stage", {
        stage: 3,
        name: "약물 상호작용",
        status: "loading",
        message: "AI가 약물과의 상호작용을 분석하고 있어요...",
      });

      const interactionAnalysis =
        await geminiClient.analyzeDrugFoodInteractions(
          foodName,
          foodAnalysis,
          drugDetails,
          diseases,
        );

      const dangerCount =
        interactionAnalysis.interactions?.filter(
          (i: any) => i.risk_level === "danger",
        ).length || 0;
      const cautionCount =
        interactionAnalysis.interactions?.filter(
          (i: any) => i.risk_level === "caution",
        ).length || 0;

      // 약물명 + 위험도 아이콘 프리뷰 생성
      const interactionPreview =
        interactionAnalysis.interactions?.slice(0, 4).map((i: any) => ({
          name: i.medicine_name || i.drug_name,
          icon:
            i.risk_level === "danger"
              ? "🔴"
              : i.risk_level === "caution"
                ? "🟡"
                : "🟢",
        })) || [];

      sendEvent("stage", {
        stage: 3,
        name: "약물 상호작용",
        status: "complete",
        message:
          dangerCount > 0
            ? `⚠️ 주의가 필요한 약물 ${dangerCount}개 발견`
            : cautionCount > 0
              ? `💡 참고할 약물 ${cautionCount}개 확인`
              : "✅ 특별한 상호작용 없음",
        data: { dangerCount, cautionCount, preview: interactionPreview },
      });

      // 🆕 약물 상호작용 데이터 미리 전송 (UI 호환: description 별칭 추가)
      sendEvent("partial", {
        type: "interactions",
        data: {
          drug_food_interactions: (interactionAnalysis.interactions || []).map(
            (i: any) => ({
              ...i,
              description: i.interaction_description,
            }),
          ),
        },
      });

      // ========== 4단계: 종합 평가 ==========
      sendEvent("stage", {
        stage: 4,
        name: "종합 평가",
        status: "loading",
        message: "AI가 최종 분석 결과를 정리하고 있어요...",
      });

      const { finalAnalysis } = await geminiClient.generateFinalAnalysis(
        foodName,
        foodAnalysis,
        interactionAnalysis,
        diseases,
        { needDetailedNutrition: needAINutritionData, publicDataFailed },
        profileInfo,
      );

      const score = 75; // 기본 점수 (TODO: 로직 개선)

      sendEvent("stage", {
        stage: 4,
        name: "종합 평가",
        status: "complete",
        message: `분석 완료!`,
      });

      // 🆕 partial 이벤트: 장단점 데이터 전송 (순차적 렌더링)
      sendEvent("partial", {
        type: "pros_cons",
        data: {
          pros: finalAnalysis.pros || [],
          cons: finalAnalysis.cons || [],
        },
      });

      // 🆕 partial 이벤트: 영양 정보 전송 (공공데이터 상세 정보 포함)
      if (finalAnalysis.nutrition) {
        // 🆕 공공데이터가 있으면 상세 영양 정보 보강 (PersonalizedPortionSection용)
        let enrichedNutrition = { ...finalAnalysis.nutrition };
        if (nutritionRows && nutritionRows.length > 0) {
          const pData = nutritionRows[0];
          enrichedNutrition = {
            ...enrichedNutrition,
            calories:
              Math.round(parseFloat(pData.AMT_NUM1 || "0")) ||
              enrichedNutrition.calories,
            protein: parseFloat(pData.AMT_NUM3 || "0"),
            carbs: parseFloat(pData.AMT_NUM5 || "0"),
            fat: parseFloat(pData.AMT_NUM4 || "0"),
            sodium: parseFloat(pData.AMT_NUM13 || "0"),
            sugar: parseFloat(pData.AMT_NUM8 || "0"),
            fiber: parseFloat(pData.AMT_NUM9 || "0"),
            potassium: parseFloat(pData.AMT_NUM17 || "0"),
            servingSize: pData.SERVING_WT || inferServingSize(foodName),
            dataSource: "식품영양성분DB",
          };
        }

        const servingStr =
          (enrichedNutrition as any).servingSize || inferServingSize(foodName);
        const servingObj = parseServingSize(servingStr);

        sendEvent("partial", {
          type: "nutrition",
          data: {
            nutrition: enrichedNutrition,
            servingSize: servingObj,
            riskFactors:
              finalAnalysis.riskFactors || foodAnalysis.riskFactors || {},
          },
        });
      }

      // partial 이벤트: timing_guide 전송
      if (finalAnalysis.timingGuide) {
        sendEvent("partial", {
          type: "timing_guide",
          data: { timing_guide: finalAnalysis.timingGuide },
        });
      }

      // partial 이벤트: 종합 요약 전송
      sendEvent("partial", {
        type: "summary",
        data: { summary: finalAnalysis.summary },
      });

      // ========== 5단계: 완료 ==========
      sendEvent("stage", {
        stage: 5,
        name: "완료",
        status: "complete",
        message: "✅ 분석 완료!",
      });

      // 데이터 소스 정리
      const dataSourceSet = new Set<string>(["Gemini AI 분석"]);
      const apiSuccessCount = drugDetails.filter(
        (d) => d.dataSource === "e약은요",
      ).length;
      if (apiSuccessCount > 0)
        dataSourceSet.add("식품의약품안전처 e약은요 API");
      if (nutritionRows?.length > 0)
        dataSourceSet.add("식품의약품안전처 식품영양성분DB");
      if (healthFoodRows?.length > 0)
        dataSourceSet.add("식품의약품안전처 건강기능식품정보");

      // 최종 결과 전송
      const detailedAnalysis = {
        summary: finalAnalysis.summary,
        pros: finalAnalysis.pros,
        cons: finalAnalysis.cons,
        nutrition: finalAnalysis.nutrition,
        servingSize: parseServingSize(
          ((finalAnalysis.nutrition as any)?.servingSize as string) ||
            inferServingSize(foodName),
        ),
        interactions: (interactionAnalysis.interactions || []).map(
          (i: any) => ({
            medicine_name: i.medicine_name,
            risk_level: i.risk_level,
            interaction_description: i.interaction_description,
            recommendation: i.recommendation,
          }),
        ),
      };

      // 🆕 [데이터 보정] 공공데이터가 있으면 AI 추론치보다 우선 적용 (정확도 100% 보장)
      if (nutritionRows && nutritionRows.length > 0) {
        const pData = nutritionRows[0];

        // 칼로리 보정 (공공데이터 우선)
        if (pData.AMT_NUM1 && detailedAnalysis.nutrition) {
          detailedAnalysis.nutrition.calories = Math.round(
            parseFloat(pData.AMT_NUM1),
          );
        }

        // 상세 영양소 주입 (파이차트 동적화용)
        Object.assign(detailedAnalysis.nutrition as any, {
          protein: parseFloat(pData.AMT_NUM3 || "0"),
          fat: parseFloat(pData.AMT_NUM4 || "0"),
          carbs: parseFloat(pData.AMT_NUM5 || "0"),
          sugar: parseFloat(pData.AMT_NUM8 || "0"),
          fiber: parseFloat(pData.AMT_NUM9 || "0"),
          sodium: parseFloat(pData.AMT_NUM13 || "0"),
          potassium: parseFloat(pData.AMT_NUM17 || "0"),
          servingSize: pData.SERVING_WT || inferServingSize(foodName),
          dataSource: "식품영양성분DB",
        });
        detailedAnalysis.servingSize = parseServingSize(
          pData.SERVING_WT || inferServingSize(foodName),
        );
      }

      const finalPayload = {
        success: true,
        data: {
          id: "stream-" + Date.now(),
          foodName: normalizedFoodName,
          score,
          analysis: finalAnalysis.summary || `${normalizedFoodName} 분석 결과`,
          detailedAnalysis,
          createdAt: new Date().toISOString(),
        },
      };

      // 🆕 분석 결과 DB에 최종 저장 (히스토리에 남김)
      try {
        const savedResult = await this.supabaseService.saveFoodAnalysis({
          foodName: normalizedFoodName,
          score,
          analysis: finalAnalysis.summary || "",
          diseases,
          userId,
          detailedAnalysis: JSON.stringify(detailedAnalysis),
        });
        if (savedResult && savedResult.length > 0) {
          finalPayload.data.id = savedResult[0].id; // 생성된 실제 DB ID로 교체
        }
      } catch (saveErr) {
        console.warn("[Stream] 최종 결과 DB 저장 실패:", saveErr.message);
      }

      sendEvent("result", finalPayload);

      // 🆕 섹션별 글로벌 캐시 저장 (비동기)
      // 연령대 계산
      const ageGroup = profileInfo?.age
        ? profileInfo.age < 20
          ? "10대"
          : profileInfo.age < 30
            ? "20대"
            : profileInfo.age < 40
              ? "30대"
              : profileInfo.age < 50
                ? "40대"
                : profileInfo.age < 60
                  ? "50대"
                  : profileInfo.age < 70
                    ? "60대"
                    : "70대+"
        : "미입력";

      const sectionConditions = {
        diseases,
        medicines: medicineNames,
        ageGroup,
        gender: profileInfo?.gender || "unknown",
      };

      console.log("=== 캐시 데이터 저장 시작 ===");
      const cachePromises = [];

      // 1. 영양 정보 (음식명만)
      cachePromises.push(
        this.supabaseService
          .saveSectionCache(
            "nutrition",
            normalizedFoodName,
            {},
            detailedAnalysis.nutrition,
            Array.from(dataSourceSet),
          )
          .catch((e) =>
            console.warn("[SectionCache] nutrition 저장 실패:", e.message),
          ),
      );

      // 2. 장단점 (음식명 + 질병)
      cachePromises.push(
        this.supabaseService
          .saveSectionCache(
            "pros_cons",
            normalizedFoodName,
            { diseases },
            { pros: detailedAnalysis.pros, cons: detailedAnalysis.cons },
            Array.from(dataSourceSet),
          )
          .catch((e) =>
            console.warn("[SectionCache] pros_cons 저장 실패:", e.message),
          ),
      );

      // 4. 약물 상호작용 (음식명 + 약물)
      cachePromises.push(
        this.supabaseService
          .saveSectionCache(
            "drug_interactions",
            normalizedFoodName,
            { medicines: medicineNames },
            detailedAnalysis.interactions || [],
            Array.from(dataSourceSet),
          )
          .catch((e) =>
            console.warn(
              "[SectionCache] drug_interactions 저장 실패:",
              e.message,
            ),
          ),
      );

      // 6. 섭취 타이밍 가이드 (음식명 + 약물)
      cachePromises.push(
        this.supabaseService
          .saveSectionCache(
            "timing_guide",
            normalizedFoodName,
            { medicines: medicineNames },
            finalAnalysis.timingGuide || null,
            Array.from(dataSourceSet),
          )
          .catch((e) =>
            console.warn("[SectionCache] timing_guide 저장 실패:", e.message),
          ),
      );

      // 7. 맞춤 권장 섭취량 (음식명 + 질병 + 나이/성별)
      cachePromises.push(
        this.supabaseService
          .saveSectionCache(
            "serving_size",
            normalizedFoodName,
            { diseases, ageGroup, gender: profileInfo?.gender || "unknown" },
            finalAnalysis.servingSize || null,
            Array.from(dataSourceSet),
          )
          .catch((e) =>
            console.warn("[SectionCache] serving_size 저장 실패:", e.message),
          ),
      );

      // 8. 종합 분석 (모든 조건)
      cachePromises.push(
        this.supabaseService
          .saveSectionCache(
            "summary",
            normalizedFoodName,
            sectionConditions,
            {
              summary: detailedAnalysis.summary,
            },
            Array.from(dataSourceSet),
          )
          .catch((e) =>
            console.warn("[SectionCache] summary 저장 실패:", e.message),
          ),
      );

      // 기존 전체 캐시도 유지 (호환성)
      const cacheKey = this.supabaseService.generateCacheKey(
        normalizedFoodName,
        diseases,
        medicineNames,
        "full",
      );
      cachePromises.push(
        this.supabaseService
          .saveCachedAnalysis({
            cacheKey,
            foodName: normalizedFoodName,
            score,
            analysis: finalAnalysis.summary || "",
            detailedAnalysis,
            diseases,
            medicines: medicineNames,
            analysisMode: "full",
          })
          .catch((err) =>
            console.warn("[Cache] 전체 캐시 저장 실패:", err.message),
          ),
      );

      // 모든 캐시 저장 비동기 대기 (프로세스 종료로 인한 누락 방지)
      await Promise.allSettled(cachePromises);
      console.log("=== 캐시 데이터 저장 완료 ===");

      console.log("=== 스트리밍 분석 완료 ===");
    } catch (error) {
      console.error("스트리밍 분석 오류:", error);
      sendEvent("error", {
        message: error.message || "분석 중 오류가 발생했습니다.",
      });
    }
  }
  // =================================================================
  // 🆕 Helper: Result01 / Admin용 food_cache 데이터 채우기
  // =================================================================
  private async _populateFoodCache(foodName: string) {
    try {
      const supabase = this.supabaseService.getClient();
      // 1. 이미 존재하는지 가볍게 체크
      const { data: existing } = await supabase
        .from("food_cache")
        .select("id")
        .eq("food_name", foodName)
        .maybeSingle();

      if (existing) return;

      console.log(
        `[FoodCache] '${foodName}' 캐시 데이터 생성 중 (for Admin)...`,
      );
      const geminiClient = await this.getGeminiClient();

      // 2. 일반 정보 생성 (영양정보, 장단점, 조리법 등)
      // nutritionData는 없으므로 undefined 전달 -> Gemini가 텍스트 요약만 생성
      const generalInfo = await geminiClient.generateGeneralFoodInfo(foodName);

      // 3. food_cache 테이블에 저장
      const { error } = await supabase.from("food_cache").insert({
        food_name: foodName,
        nutrition_json: null, // 상세 수치 데이터는 없음
        general_analysis_json: JSON.stringify({
          general_benefit: generalInfo.general_benefit,
          general_harm: generalInfo.general_harm,
          nutrition_summary: generalInfo.nutrition_summary,
        }),
        cooking_tips_json: JSON.stringify(generalInfo.cooking_tips),
        updated_at: new Date().toISOString(),
      });

      if (error) {
        if (error.code === "23505") {
          // unique violation -> harmless race condition
        } else {
          console.warn(`[FoodCache] Insert failed: ${error.message}`);
        }
      } else {
        console.log(`[FoodCache] '${foodName}' 캐시 생성 완료`);
      }
    } catch (e) {
      console.warn(`[FoodCache] Unexpected error: ${e.message}`);
    }
  }

  /**
   * 유저별 최근 음식 분석 이력 조회
   * @param deviceId - 기기 ID
   * @param limit - 최대 조회 개수 (기본 10)
   */
  async getMyFoodHistory(deviceId: string, limit: number = 10) {
    try {
      const userId = await this.usersService.getUserIdByDeviceId(deviceId);
      if (!userId) {
        return { success: true, data: [] };
      }

      const supabase = this.supabaseService.getClient();
      const { data, error } = await supabase
        .from("food_analysis")
        .select(
          "id, food_name, score, analysis, image_url, detailed_analysis, created_at, analysis_mode",
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(limit);

      if (error) {
        console.error("[FoodHistory] 조회 실패:", error.message);
        return { success: true, data: [] };
      }

      return {
        success: true,
        data: data || [],
      };
    } catch (e) {
      console.error("[FoodHistory] 오류:", e.message);
      return { success: true, data: [] };
    }
  }
}
