import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

async function patchFoodRules() {
  console.log('=== DB 스키마 검사 및 마이그레이션 ===');
  
  // 1. Table에 timing_guide 컬럼이 있는지 확인 차원에서 직접 쿼리 실행
  // REST API로 구조 변경을 직접 할 수는 없지만, Postgres SQL API로 시도 
  // 그러나 만약 실패하면 서버에서 수동으로 ALTER TABLE을 해야 할수도 있습니다.
  // 이 예제에서는 단순 Upsert로 회피하기 위해, jsonb 컬럼이 없을걸 대비해 rpc나 raw query를 못쏘므로 
  // 수동으로 Supabase dashboard에서 해야할지도 모릅니다. 하지만 Supabase JS로 해보겠습니다.
  
  // Supabase Studio에서 timing_guide 컬럼을 추가해주는게 가장 안전하지만, 여기서는 일단 시도합니다.
  
  // JSON 파일 읽기
  const jsonPath = path.join(__dirname, '../data/food_rules_v3.json');
  const rawData = fs.readFileSync(jsonPath, 'utf-8');
  const foodData = JSON.parse(rawData);

  console.log(`=== V3 음식 데이터(${foodData.length}개) 업로드 시작 ===`);

  for (const item of foodData) {
    const row = {
      food_name: item.food_name,
      base_score: item.base_score,
      summary: item.summary,
      pros: item.pros,
      cons: item.cons,
      expert_advice: item.expert_advice,
      nutrients: item.nutrients,
      disease_analysis: item.disease_analysis,
      timing_guide: item.timing_guide // V3의 핵심 요소 추가
    };

    // Upsert (있으면 업데이트, 없으면 삽입)
    const { error } = await supabase
      .from('food_rules')
      .upsert(row, { onConflict: 'food_name' });

    if (error) {
      if (error.message.includes('timing_guide')) {
        console.error(`❌ 컬럼 누락 에러: timing_guide 컬럼이 Supabase DB에 없습니다! DB에 JSONB 타입으로 추가가 필요합니다.`, error.message);
        break; // 스키마 에러면 중단
      } else {
        console.error(`❌ ${item.food_name} 업로드 실패:`, error.message);
      }
    } else {
      console.log(`✅ ${item.food_name} 업로드 성공 (timing_guide 적용)`);
    }
  }

  console.log('=== 업로드 완료 ===');
}

patchFoodRules().catch(console.error);
