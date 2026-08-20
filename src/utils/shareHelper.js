import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

/**
 * Blob 데이터를 base64 string으로 변환
 * @param {Blob} blob 
 * @returns {Promise<string>}
 */
const blobToBase64 = (blob) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onloadend = () => {
      resolve(reader.result);
    };
    reader.readAsDataURL(blob);
  });
};

/**
 * canvas를 blob으로 캡처
 * @param {HTMLCanvasElement} canvas 
 * @returns {Promise<Blob>}
 */
const canvasToBlob = (canvas) => {
  return new Promise((resolve) => {
    canvas.toBlob(resolve, "image/png");
  });
};

/**
 * 분석 결과를 다른 앱에 공유
 *
 * 이 모듈은 컴포넌트가 아니라 모달을 직접 띄울 수 없으므로, 알림은 호출부가 넘겨주는
 * `notify` 콜백으로 위임한다(원시 브라우저 alert 대체). 넘기지 않으면 조용히 로그만 남긴다.
 *
 * @param {HTMLCanvasElement} canvas - 캡처된 html2canvas 결과물
 * @param {string} foodOrMedicineName - 음식 또는 약물 이름
 * @param {{ notify?: (message: string) => void }} [options]
 */
export const shareAnalysisResult = async (
  canvas,
  foodOrMedicineName,
  { notify } = {},
) => {
  if (!canvas) return;

  try {
    const blob = await canvasToBlob(canvas);

    if (Capacitor.isNativePlatform()) {
      // 네이티브 앱 환경: @capacitor/share + @capacitor/filesystem 캐시 파일 공유 패턴
      const base64DataUrl = await blobToBase64(blob);
      const base64Data = base64DataUrl.split(",")[1];
      const fileName = `checkyak_share_${Date.now()}.png`;

      // 1. 임시 캐시 디렉토리에 파일 작성
      const fileResult = await Filesystem.writeFile({
        path: fileName,
        data: base64Data,
        directory: Directory.Cache,
      });

      // 2. 파일 공유 트리거
      await Share.share({
        title: `[체크약] ${foodOrMedicineName} 분석 결과`,
        text: `체크약에서 분석한 ${foodOrMedicineName} 결과입니다.`,
        url: fileResult.uri,
        dialogTitle: "결과 이미지 공유하기",
      });

      // 3. 임시 파일 비동기 삭제 (공유 창이 뜬 후에는 리소스를 바로 안전하게 회수합니다.)
      setTimeout(async () => {
        try {
          await Filesystem.deleteFile({
            path: fileName,
            directory: Directory.Cache,
          });
        } catch (e) {
          console.warn("Temporary share file delete failed:", e);
        }
      }, 5000);
    } else {
      // 일반 웹 브라우저 환경: Web Share API 및 다운로드 폴백
      const file = new File([blob], `${foodOrMedicineName}_analysis.png`, {
        type: "image/png",
      });

      if (
        navigator.share &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `[체크약] ${foodOrMedicineName} 분석 결과`,
          files: [file],
        });
      } else {
        // Web Share API를 지원하지 않는 브라우저인 경우 다운로드로 폴백
        saveAnalysisResultWeb(blob, foodOrMedicineName);
      }
    }
  } catch (error) {
    console.error("공유 중 오류가 발생했습니다:", error);
    // 사용자가 공유창을 닫은 단순 취소 에러인 경우 알리지 않습니다.
    if (error.name !== "AbortError" && !error.message?.includes("Share canceled")) {
      notify?.("공유하기 중 오류가 발생했습니다. 다시 시도해주세요.");
    }
  }
};

/**
 * 분석 결과 이미지를 디바이스/PC에 저장
 *
 * 알림은 `notify` 콜백으로 위임한다(위 shareAnalysisResult 와 동일한 이유).
 *
 * @param {HTMLCanvasElement} canvas - 캡처된 html2canvas 결과물
 * @param {string} foodOrMedicineName - 음식 또는 약물 이름
 * @param {{ notify?: (message: string) => void }} [options]
 */
export const saveAnalysisResult = async (
  canvas,
  foodOrMedicineName,
  { notify } = {},
) => {
  if (!canvas) return;

  try {
    const blob = await canvasToBlob(canvas);

    if (Capacitor.isNativePlatform()) {
      // 네이티브 앱 환경: @capacitor/filesystem을 통해 기기 Documents 디렉토리에 저장
      const base64DataUrl = await blobToBase64(blob);
      const base64Data = base64DataUrl.split(",")[1];
      const fileName = `checkyak_${foodOrMedicineName.replace(/\s+/g, "_")}_${Date.now()}.png`;

      await Filesystem.writeFile({
        path: fileName,
        data: base64Data,
        directory: Directory.Documents,
      });

      notify?.("이미지가 기기의 문서(Documents) 폴더에 저장되었습니다.");
    } else {
      // 일반 웹 브라우저 환경
      saveAnalysisResultWeb(blob, foodOrMedicineName);
    }
  } catch (error) {
    console.error("이미지 저장 중 오류가 발생했습니다:", error);
    notify?.("이미지 저장 중 오류가 발생했습니다. 다시 시도해주세요.");
  }
};

/**
 * 웹 환경 전용 이미지 다운로드 헬퍼
 */
const saveAnalysisResultWeb = (blob, name) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `체크약_${name.replace(/\s+/g, "_")}_분석.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
