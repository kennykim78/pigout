require("dotenv").config({ path: "backend/.env" });
const { GoogleGenerativeAI } = require("@google/generative-ai");
const axios = require("axios");
const fs = require("fs");

async function testImageAnalysis() {
  const apiKey = process.env.GEMINI_API_KEY;
  const apiBase = process.env.GEMINI_API_BASE;

  console.log("=== 환경 설정 확인 ===");
  console.log("API Key:", apiKey ? apiKey.substring(0, 10) + "..." : "NOT SET");
  console.log("API Base:", apiBase || "(not set, default v1beta)");
  console.log("SDK version: 0.24.1");
  console.log();

  // 1. SDK 텍스트 테스트
  console.log("=== [1] SDK 텍스트 분석 테스트 (gemini-2.5-flash) ===");
  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
    const result = await model.generateContent("한국어로 '안녕하세요'라고만 답하세요.");
    const text = result.response.text();
    console.log("✅ SDK 텍스트 성공:", text.trim());
  } catch (e) {
    console.error("❌ SDK 텍스트 실패:", e.message);
  }
  console.log();

  // 2. REST API v1 테스트
  console.log("=== [2] REST API v1 테스트 (gemini-2.5-flash) ===");
  try {
    const url = `https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const resp = await axios.post(url, {
      contents: [{ parts: [{ text: "한국어로 '안녕'이라고만 답하세요." }] }]
    }, { timeout: 30000 });
    const text = resp.data.candidates?.[0]?.content?.parts?.[0]?.text;
    console.log("✅ REST v1 성공:", text?.trim());
  } catch (e) {
    console.error("❌ REST v1 실패:", e.response?.data?.error?.message || e.message);
  }
  console.log();

  // 3. REST API v1beta 테스트
  console.log("=== [3] REST API v1beta 테스트 (gemini-2.5-flash) ===");
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const resp = await axios.post(url, {
      contents: [{ parts: [{ text: "한국어로 '안녕'이라고만 답하세요." }] }]
    }, { timeout: 30000 });
    const text = resp.data.candidates?.[0]?.content?.parts?.[0]?.text;
    console.log("✅ REST v1beta 성공:", text?.trim());
  } catch (e) {
    console.error("❌ REST v1beta 실패:", e.response?.data?.error?.message || e.message);
  }
  console.log();

  // 4. 이미지 분석 SDK 테스트 (작은 테스트 이미지)
  console.log("=== [4] SDK 이미지 분석 테스트 (gemini-2.5-flash) ===");
  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    // 1x1 빨간 JPEG pixel (최소 테스트 이미지)
    const tinyJpegBase64 = "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYI4Q/SFhSRTKTC/0ASgA=";

    const result = await model.generateContent([
      "이 이미지에 무엇이 보이나요? 한 줄로만 답하세요.",
      { inlineData: { mimeType: "image/jpeg", data: tinyJpegBase64 } }
    ]);
    const text = result.response.text();
    console.log("✅ SDK 이미지 분석 성공:", text.trim());
  } catch (e) {
    console.error("❌ SDK 이미지 분석 실패:", e.message);
    // SDK 내부 URL 확인
    if (e.message.includes("v1beta") || e.message.includes("v1/")) {
      console.log("   → SDK가 사용한 URL:", e.message.match(/https:\/\/[^\s]+/)?.[0]);
    }
  }
  console.log();

  // 5. REST API 이미지 분석 테스트 (.env의 GEMINI_API_BASE 사용)
  console.log(`=== [5] REST API 이미지 분석 테스트 (GEMINI_API_BASE=${apiBase}) ===`);
  try {
    const tinyJpegBase64 = "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYI4Q/SFhSRTKTC/0ASgA=";
    const base = apiBase || "https://generativelanguage.googleapis.com/v1beta";
    const url = `${base}/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const resp = await axios.post(url, {
      contents: [{ parts: [
        { text: "이 이미지에 무엇이 보이나요? 한 줄로만 답하세요." },
        { inlineData: { mimeType: "image/jpeg", data: tinyJpegBase64 } }
      ] }]
    }, { timeout: 30000 });
    const text = resp.data.candidates?.[0]?.content?.parts?.[0]?.text;
    console.log("✅ REST 이미지 분석 성공:", text?.trim());
  } catch (e) {
    console.error("❌ REST 이미지 분석 실패:", e.response?.data?.error?.message || e.message);
    console.log("   → 요청 URL:", `${apiBase}/models/gemini-2.5-flash:generateContent`);
  }

  console.log("\n=== 진단 요약 ===");
  console.log("현재 .env GEMINI_API_BASE:", apiBase);
  console.log("코드 getBaseUrl() 기본값: v1beta");
  console.log(".env에 GEMINI_API_BASE가 'v1'으로 설정되어 있으면,");
  console.log("REST 폴백 호출 시 v1 엔드포인트를 사용하게 됩니다.");
}

testImageAnalysis();
