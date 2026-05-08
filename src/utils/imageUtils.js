/**
 * 이미지 유틸리티
 *
 * - 이미지 압축 (canvas 기반)
 */

/**
 * 이미지 파일을 지정된 크기 이하로 압축
 *
 * @param {File} file - 원본 이미지 파일
 * @param {number} maxSizeInBytes - 목표 최대 파일 크기 (bytes)
 * @param {object} [options] - 추가 옵션
 * @param {number} [options.maxDimension=1280] - 최대 가로/세로 픽셀
 * @param {number} [options.minQuality=0.3] - 최소 JPEG 품질 (0.0 ~ 1.0)
 * @returns {Promise<File>} 압축된 이미지 파일
 */
export const compressImage = (file, maxSizeInBytes, options = {}) => {
  const { maxDimension = 1280, minQuality = 0.3 } = options;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;

        if (width > height && width > maxDimension) {
          height = (height * maxDimension) / width;
          width = maxDimension;
        } else if (height > maxDimension) {
          width = (width * maxDimension) / height;
          height = maxDimension;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.9;
        const tryCompress = () => {
          canvas.toBlob(
            (blob) => {
              if (blob.size <= maxSizeInBytes || quality <= minQuality) {
                resolve(
                  new File([blob], file.name, {
                    type: "image/jpeg",
                    lastModified: Date.now(),
                  }),
                );
              } else {
                quality -= 0.1;
                tryCompress();
              }
            },
            "image/jpeg",
            quality,
          );
        };
        tryCompress();
      };
      img.onerror = reject;
    };
    reader.onerror = reject;
  });
};
