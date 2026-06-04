import { Injectable, HttpException, HttpStatus } from "@nestjs/common";
import { SupabaseService } from "../supabase/supabase.service";
import { UsersService } from "../users/users.service";
import { ImageService } from "../image/image.service";
import { FoodCacheService } from "./food-cache.service";

/**
 * 퀵 분석 서비스 (공공데이터 없이 AI만으로 빠른 분석)
 * - simpleAnalyzeFoodByText: 텍스트 기반 빠른 분석 (Result01용)
 * - simpleAnalyzeFood: 이미지+텍스트 기반 빠른 분석 (Result01용)
 * - quickAnalyzeImage: 이미지에서 음식명만 추출
 */
@Injectable()
export class FoodQuickAnalysisService {
  private geminiClient: any = null;

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly usersService: UsersService,
    private readonly imageService: ImageService,
    private readonly foodCacheService: FoodCacheService,
  ) {}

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

  // 경량 텍스트 분석: 공공데이터 없이 순수 AI 지식만으로 빠른 분석
  async simpleAnalyzeFoodByText(
    foodName: string,
    diseases: string[] = [],
    deviceId?: string,
    userProfile?: { age?: number; gender?: string },
  ) {
    try {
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

      const normalizedFoodName = normalizeFoodName(foodName);
      console.log(`[정규화] ${foodName} → ${normalizedFoodName}`);

      const foodRule =
        await this.supabaseService.getFoodRule(normalizedFoodName);

      if (foodRule) {
        console.log("[계층적 분석] DB 규칙 기반 분석 - AI 호출 생략");

        let finalScore = foodRule.baseScore;
        const warnings: string[] = [];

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

        finalScore = Math.max(10, Math.min(100, finalScore));

        const analysis =
          warnings.length > 0
            ? `${foodRule.summary}\n⚠️ 주의: ${warnings.join(" / ")}`
            : foodRule.summary;

        const result = await this.supabaseService.saveFoodAnalysis({
          foodName: normalizedFoodName,
          score: finalScore,
          analysis,
          diseases,
          userId,
          analysisMode: "quick",
        });

        let ruleBasedImageUrl = foodRule.imageUrl || null;
        
        // 이미지 처리 백그라운드 비동기화 (Non-blocking)
        const processImageBackground = async () => {
          try {
            let imgUrl = await this.supabaseService.findExistingFoodImage(normalizedFoodName);
            if (!imgUrl) {
              console.log("[규칙 기반] YouTube 이미지 검색 백그라운드 시작:", normalizedFoodName);
              const ytResult = await this.imageService.searchYoutubeContent(
                `${normalizedFoodName} 레시피`,
              );
              if (ytResult?.imageUrl) {
                imgUrl = await this.imageService.processAndUploadImage(
                  ytResult.imageUrl,
                  `rule_${Date.now()}`,
                );
                console.log("[규칙 기반] YouTube 이미지 업로드 완료:", imgUrl);
                // 규칙 테이블 및 분석 이력에 이미지 주입
                await supabase
                  .from("food_rules")
                  .update({ image_url: imgUrl })
                  .eq("food_name", normalizedFoodName);
              }
            }
          } catch (imgErr) {
            console.warn("[규칙 기반] 백그라운드 이미지 처리 실패:", imgErr.message);
          }
        };

        // 기존 이미지가 있는지만 빠르게 동기 조회하고, 없으면 백그라운드로 탐색 넘김
        try {
          if (!ruleBasedImageUrl) {
            ruleBasedImageUrl = await this.supabaseService.findExistingFoodImage(normalizedFoodName);
          }
          if (!ruleBasedImageUrl) {
            // 백그라운드 비동기 실행 (대기 없음)
            processImageBackground();
          }
        } catch (imgErr) {
          console.warn("[규칙 기반] 빠른 이미지 조회 실패:", imgErr.message);
        }

        const toArray = (str: string | string[]): string[] => {
          if (Array.isArray(str)) return str;
          if (!str) return [];
          return str
            .split(/[,，]/)
            .map((s) => s.trim())
            .filter(Boolean);
        };

        // ── 약물 상호작용 분석 (글로벌 캐시 우선, 캐시 미스 시 AI 경량 분석 병렬 처리) ──
        const drugInteractions: Array<{
          medicine_name: string;
          risk_level: string;
          interaction_description: string;
          recommendation: string;
        }> = [];

        if (medicines && medicines.length > 0) {
          try {
            const ageGroup = this.supabaseService.getAgeGroupLabel(
              userProfile?.age,
            );
            const gender = userProfile?.gender || "all";
            const medicineNames = medicines.map((m: any) => m.name);

            // 1) 캐시에서 배치 조회
            const cached =
              await this.supabaseService.getFoodMedicineInteractions(
                normalizedFoodName,
                medicineNames,
                ageGroup,
                gender,
              );

            // 2) 캐시 미스 약물 → AI 경량 분석 병렬 실행
            const geminiClientForFMIC = await this.getGeminiClient();
            const savePromises: Promise<void>[] = [];
            const aiAnalysisPromises: Promise<{ medicineName: string; result: any }>[] = [];

            for (const medicine of medicines) {
              const mName = medicine.name;
              if (cached.has(mName)) {
                const c = cached.get(mName)!;
                drugInteractions.push({
                  medicine_name: mName,
                  risk_level: c.risk_level,
                  interaction_description: c.description,
                  recommendation: c.recommendation,
                });
              } else {
                // AI 분석 리스트 준비
                aiAnalysisPromises.push(
                  geminiClientForFMIC.analyzeFoodMedicinePair(
                    normalizedFoodName,
                    mName,
                    userProfile,
                  ).then((result: any) => ({ medicineName: mName, result }))
                );
              }
            }

            if (aiAnalysisPromises.length > 0) {
              console.log(`[순수AI] ${aiAnalysisPromises.length}건 약물 상호작용 병렬 분석 실행`);
              const resolvedAIResults = await Promise.all(aiAnalysisPromises);
              
              for (const { medicineName, result } of resolvedAIResults) {
                drugInteractions.push({
                  medicine_name: medicineName,
                  risk_level: result.risk_level,
                  interaction_description: result.description,
                  recommendation: result.recommendation,
                });

                // 글로벌 캐시에 비동기 저장 목록에 추가
                savePromises.push(
                  this.supabaseService.saveFoodMedicineInteraction({
                    foodName: normalizedFoodName,
                    medicineName: medicineName,
                    ageGroup,
                    gender,
                    riskLevel: result.risk_level,
                    description: result.description,
                    recommendation: result.recommendation,
                  }),
                );
              }
            }

            // 저장 요청 비동기 처리 (결과 대기 없음)
            if (savePromises.length > 0) {
              Promise.all(savePromises).catch((e) =>
                console.warn("[FMIC] 글로벌 캐시 저장 실패:", e.message),
              );
            }

            console.log(
              `[규칙 기반] 약물 상호작용 분석 완료: ${drugInteractions.length}건 (캐시: ${cached.size}건)`,
            );
          } catch (drugErr) {
            console.warn(
              "[규칙 기반] 약물 상호작용 분석 오류:",
              drugErr.message,
            );
          }
        }

        // ── pros/cons 폴백: DB에 없으면 AI로 생성 ──
        let prosArr = toArray(foodRule.pros);
        let consArr = toArray(foodRule.cons);
        if (!prosArr.length || !consArr.length) {
          try {
            const geminiForTags = await this.getGeminiClient();
            const tags = await geminiForTags.generateText(
              `음식 "${normalizedFoodName}"의 장점 3가지와 단점 3가지를 아래 JSON 형식으로만 응답하세요.\n{"pros":["태그1","태그2","태그3"],"cons":["태그1","태그2","태그3"]}`,
            );
            const parsed = geminiForTags.extractJsonObject(tags);
            if (!prosArr.length && Array.isArray(parsed?.pros))
              prosArr = parsed.pros;
            if (!consArr.length && Array.isArray(parsed?.cons))
              consArr = parsed.cons;
          } catch (tagErr) {
            console.warn("[규칙 기반] pros/cons AI 생성 실패:", tagErr.message);
          }
        }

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

        const generateRiskFactors = (nutrients: any) => {
          if (!nutrients) return {};
          const n = parseNutrients(nutrients);
          return {
            highSodium: n.sodium > 400,
            highSugar: n.sugar > 10,
            highFat: n.fat > 15,
            highCalories: n.calories > 300,
            highPotassium: n.potassium > 300,
            lowFiber: n.fiber < 1,
          };
        };

        const responseData = {
          id: result[0].id,
          foodName: result[0].food_name,
          imageUrl: ruleBasedImageUrl,
          score: result[0].score,
          analysis: result[0].analysis,
          detailedAnalysis: {
            goodPoints: prosArr,
            badPoints: consArr,
            pros: prosArr,
            cons: consArr,

            summary: foodRule.summary,
            warnings: warnings,
            expertAdvice: foodRule.expertAdvice,

            nutrition: parseNutrients(foodRule.nutrients),

            servingSize: foodRule.servingSize || { amount: 100, unit: "g" },

            riskFactors: generateRiskFactors(foodRule.nutrients),

            medicalAnalysis: {
              drug_food_interactions: drugInteractions,
            },
            drug_food_interactions: drugInteractions,
            interactions: drugInteractions,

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

        const result = await this.supabaseService.saveFoodAnalysis({
          foodName: cachedResult.food_name,
          score: cachedResult.score,
          analysis: cachedResult.analysis,
          diseases,
          userId,
        });

        const compressedDetails = compressAnalysisForResult01(
          cachedResult.detailed_analysis,
        );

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
          imageUrl: cachedImageUrl,
          score: result[0].score,
          analysis: result[0].analysis,
          detailedAnalysis: {
            ...compressedDetails,
            cached: true,
            cacheHitCount: cachedResult.hit_count,
          },
          createdAt: result[0].created_at,
        };

        this.foodCacheService
          .populateFoodCache(cachedResult.food_name)
          .catch((e) =>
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

      const geminiClient = await this.getGeminiClient();
      const aiAnalysis = await geminiClient.quickAIAnalysis(
        normalizedFoodName,
        diseases,
        medicineNames,
        enhancedMedicineInfo.length > 0 ? enhancedMedicineInfo : undefined,
        diseaseEnhancedInfo.length > 0 ? diseaseEnhancedInfo : undefined,
        userProfile,
      );
      console.log(
        `[순수AI] Gemini 분석 완료 (약 강화정보: ${enhancedMedicineInfo.length}, 질병 강화정보: ${diseaseEnhancedInfo.length})`,
      );

      const score = aiAnalysis.suitabilityScore || 60;

      const analysis =
        aiAnalysis.briefSummary ||
        `${normalizedFoodName}은(는) 적당량 드시면 괜찮아요! 😊`;

      const lightweightDetails = {
        briefSummary: aiAnalysis.briefSummary || analysis,
        dataSources: ["AI 전문가 분석 (Gemini)"],
        mode: "quick-ai",
      };

      await this.supabaseService.saveCachedAnalysis({
        cacheKey,
        foodName: normalizedFoodName,
        diseases,
        medicines: medicineNames,
        score,
        analysis,
        detailedAnalysis: lightweightDetails,
        analysisMode: "quick-ai",
      });

      let imageUrl = null;

      // 이미지 처리 백그라운드 비동기화 (Non-blocking)
      const processAiImageBackground = async (analysisRecordId: string) => {
        try {
          console.log("[SimpleAnalyze] 이미지 생성 시도 (백그라운드):", normalizedFoodName);
          let imgUrl = await this.supabaseService.findExistingFoodImage(normalizedFoodName);

          if (!imgUrl) {
            console.log("[SimpleAnalyze] YouTube 검색 시도 (백그라운드):", normalizedFoodName);
            const ytResult = await this.imageService.searchYoutubeContent(
              `${normalizedFoodName} 레시피`,
            );

            if (ytResult?.imageUrl) {
              const safeFileName = `simple_yt_${Date.now()}`;
              imgUrl = await this.imageService.processAndUploadImage(
                ytResult.imageUrl,
                safeFileName,
              );
              console.log("[SimpleAnalyze] YouTube 이미지 업로드 완료:", imgUrl);
            }
          }

          if (imgUrl) {
            // DB 레코드 업데이트
            const supabase = this.supabaseService.getClient();
            await supabase
              .from("food_analysis")
              .update({ image_url: imgUrl })
              .eq("id", analysisRecordId);
          }
        } catch (imgErr) {
          console.warn("[SimpleAnalyze] 백그라운드 이미지 처리 실패:", imgErr.message);
        }
      };

      // 기존 이미지가 있는지만 빠르게 동기 조회
      try {
        imageUrl = await this.supabaseService.findExistingFoodImage(normalizedFoodName);
      } catch (imgErr) {
        console.warn("[SimpleAnalyze] 빠른 이미지 조회 실패:", imgErr.message);
      }

      // 1차 DB 저장
      const result = await this.supabaseService.saveFoodAnalysis({
        foodName: normalizedFoodName,
        imageUrl,
        score,
        analysis,
        diseases,
        userId,
      });

      // 이미지가 없고 동기 조회에서 null이었다면 백그라운드 탐색 트리거
      if (!imageUrl && result?.[0]?.id) {
        processAiImageBackground(result[0].id);
      }

      this.foodCacheService
        .populateFoodCache(normalizedFoodName)
        .catch((e) =>
          console.warn("[FoodCache] Population failed:", e.message),
        );


      const compressedDetails = compressAnalysisForResult01(lightweightDetails);

      const responseData = {
        id: result[0].id,
        foodName: result[0].food_name,
        imageUrl: result[0].image_url,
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

        this.foodCacheService
          .populateFoodCache(cachedResult.food_name)
          .catch((e) =>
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

      const geminiClient = await this.getGeminiClient();
      const aiAnalysis = await geminiClient.quickAIAnalysis(
        actualFoodName,
        diseases,
        medicineNames,
        undefined,
        diseaseEnhancedInfo.length > 0 ? diseaseEnhancedInfo : undefined,
        userProfile,
      );
      console.log(
        `[simpleAnalyze] AI 분석 완료 (질병 강화정보: ${diseaseEnhancedInfo.length})`,
      );

      const score = aiAnalysis.suitabilityScore || 60;

      const analysis =
        aiAnalysis.briefSummary ||
        `${actualFoodName}은(는) 적당량 드시면 괜찮아요! 😊`;

      const lightweightDetails = {
        briefSummary: aiAnalysis.briefSummary || analysis,
        dataSources: ["AI 전문가 분석 (Gemini)"],
        mode: "quick-ai",
      };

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

      const result = await this.supabaseService.saveFoodAnalysis({
        foodName: actualFoodName,
        imageUrl,
        score,
        analysis,
        diseases,
        userId,
      });

      this.foodCacheService
        .populateFoodCache(actualFoodName)
        .catch((e) =>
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

  async quickAnalyzeImage(imageBase64: string) {
    try {
      console.log("빠른 이미지 분석 시작...");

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
}
