import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import axios from 'axios';

dotenv.config();

const API_KEY = process.env.GEMINI_API_KEY || '';
const MODEL = 'gemini-2.5-flash';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;

const NEW_FOODS = [
  '밥', '잡곡밥', '김밥', '비빔밥', '볶음밥', '김치볶음밥', '호박죽', '전복죽', '삼계죽', '곤드레밥',
  '김치찌개', '된장찌개', '순두부찌개', '부대찌개', '청국장찌개', '삼계탕', '갈비탕', 
  '설렁탕', '육개장', '감자탕', '곰탕', '추어탕', '미역국', '떡국', '콩나물국', '소고기무국', '황태해장국',
  '불고기', '갈비', '제육볶음', '돼지갈비', '닭갈비', '찜닭', '닭볶음탕', '소고기구이', '한우', '육회', '돈까스', '스테이크', '제육덮밥',
  '냉면', '칼국수', '잔치국수', '비빔국수', '순대', '튀김', '어묵', '만두', '수제비', '우동', '쫄면', '막국수',
  '김치', '깍두기', '시금치나물', '콩나물무침', '계란찜', '계란말이', '김치전', '파전', '해물파전', '족발', '보쌈', '두부부침', '멸치볶음',
  '짬뽕', '탕수육', '마라탕', '마라샹궈', '깐풍기', '유린기', '팔보채', '잡채',
  '샌드위치', '햄버거', '피자', '파스타', '리조또', '샐러드', '고등어구이', '연어회', '참치회', '초밥',
  '콜라', '주스', '아이스크림', '포도', '딸기', '참외', '고구마', '감자', '바나나', '견과류', '요거트'
];

async function generateFoodRules() {
  const dataDir = path.join(__dirname, '../data');
  const existingDataPath = path.join(dataDir, 'food_rules_v3.json');
  let existingData: Record<string, any> = {};
  
  if (fs.existsSync(existingDataPath)) {
    const raw = fs.readFileSync(existingDataPath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      parsed.forEach(item => { if (item.food_name) existingData[item.food_name] = item; });
    } else {
      existingData = parsed;
    }
  }

  const foodsToProcess = NEW_FOODS.filter(f => !existingData[f]);
  console.log(`=== ${foodsToProcess.length}개 음식 규칙 데이터 생성 시작 ===`);
  
  const batchSize = 5; 
  for (let i = 0; i < foodsToProcess.length; i += batchSize) {
    const batch = foodsToProcess.slice(i, i + batchSize);
    console.log(`\n[Batch ${Math.floor(i/batchSize) + 1}] 처리 중: ${batch.join(', ')}`);
    
    const prompt = `당신은 영양학 및 의학 전문가입니다. 아래 음식들에 대해 각각 다음 형식의 JSON 데이터를 생성해주세요.
## 음식 목록: ${batch.join(', ')}
## 분석 대상 질병: 당뇨, 고혈압, 고지혈증, 신장질환, 통풍, 간질환, 심장질환, 위장질환, 갑상선질환, 빈혈 (총 10개)
## 출력 형식 (각 음식마다):
{
  "음식명": {
    "synonyms": ["유의어"],
    "base_score": 0-100 사이 정수,
    "summary": "1-2문장 요약",
    "pros": "장점1, 장점2, 장점3",
    "cons": "단점1, 단점2",
    "expert_advice": "전문가 조언",
    "timing_guide": {
      "recommendedTime": "추천 시간대",
      "avoidTime": "피해야 할 시간대",
      "reason": "이유"
    },
    "nutrients": { "calories": 0, "protein": 0, "carbs": 0, "fat": 0, "fiber": 0, "sodium": 0, "potassium": 0, "sugar": 0 },
    "disease_analysis": {
      "당뇨": { "scoreModifier": -20, "risk": "caution", "reason": "이유" },
      ... (10개 질병 모두)
    }
  }
}
**반드시 유효한 JSON만 출력하세요. 설명 없이 순수 JSON만.**`;

    try {
      const response = await axios.post(API_URL, {
        contents: [{ parts: [{ text: prompt }] }]
      }, { timeout: 60000 });

      let text = response.data.candidates[0].content.parts[0].text;
      text = text.replace(/```json/g, '').replace(/```/g, '').trim();
      const batchData = JSON.parse(text);
      
      for (const [key, value] of Object.entries(batchData)) {
        (value as any).food_name = key;
        existingData[key] = value;
      }
      
      const dataArray = Object.values(existingData);
      fs.writeFileSync(existingDataPath, JSON.stringify(dataArray, null, 2), 'utf-8');
      console.log(`✅ Batch 완료. 현재 총 ${dataArray.length}개`);
      
      await new Promise(r => setTimeout(r, 2000)); // Rate limit 보호
    } catch (error: any) {
      console.error(`❌ 실패:`, error.response?.data || error.message);
      break;
    }
  }
}

generateFoodRules();
