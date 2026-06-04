const axios = require('axios');

async function testWikipediaImage(foodName) {
  try {
    console.log(`[테스트] 위키피디아 이미지 검색 시작: ${foodName}`);
    const response = await axios.get("https://ko.wikipedia.org/w/api.php", {
      params: {
        action: "query",
        prop: "pageimages",
        format: "json",
        piprop: "thumbnail",
        pithumbsize: 600,
        titles: foodName,
        redirects: 1,
      },
      headers: {
        "User-Agent": "PigoutApp/1.0 (contact@pigout.app)"
      },
      timeout: 3000,
    });

    const pages = response.data?.query?.pages;
    if (pages) {
      const pageId = Object.keys(pages)[0];
      console.log(`[테스트] 반환된 Page ID: ${pageId}`);
      if (pageId && pageId !== "-1") {
        const thumbnail = pages[pageId]?.thumbnail;
        if (thumbnail?.source) {
          console.log(`[테스트] ✅ 이미지 찾기 성공!`);
          console.log(`[테스트] 이미지 URL: ${thumbnail.source}`);
          return thumbnail.source;
        }
      }
    }
    console.log(`[테스트] ❌ 매칭되는 문서 혹은 이미지가 위키백과에 없습니다.`);
    // Fallback 주소 구성 테스트
    const fallbackUrl = `https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&h=400&q=80&sig=${encodeURIComponent(foodName)}`;
    console.log(`[테스트] 대체 Unsplash URL: ${fallbackUrl}`);
    return fallbackUrl;
  } catch (error) {
    console.error(`[테스트] 🚨 오류 발생: ${error.message}`);
  }
}

async function run() {
  // 대표적으로 위키백과에 이미지가 확실히 존재하는 음식 테스트
  await testWikipediaImage("비빔밥");
  console.log("\n-----------------------------------\n");
  // 매칭되진 않지만 리다이렉트나 대체 작동 테스트
  await testWikipediaImage("불고기");
  console.log("\n-----------------------------------\n");
  // 아예 없는 이름 (대체 Unsplash 작동 여부)
  await testWikipediaImage("맛있는초콜릿케이크123");
}

run();
