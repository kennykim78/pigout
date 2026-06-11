#!/usr/bin/env ts-node

/**
 * Supabase Storage 버킷 폐기(Decommission) 헬퍼
 *
 * ⚠️ 파괴적이며 되돌릴 수 없는 작업이다. 자세한 절차/사전조건은
 *    backend/scripts/decommission-buckets.md 런북을 먼저 읽을 것.
 *
 * 안전장치:
 *   - 기본 동작은 DRY-RUN: 무엇을 삭제할지 "목록만" 출력하고 아무것도 지우지 않는다.
 *   - 실제 삭제는 명시적 --confirm 플래그가 있을 때만 수행한다.
 *   - 버킷 이름은 인자로 받는다 (지정하지 않으면 아무 작업도 하지 않음).
 *   - 빌드/배포에 연결 금지. 사람이 직접 실행하는 수동 도구.
 *
 * 사용법:
 *   # dry-run (아무것도 삭제 안 함)
 *   npx ts-node scripts/decommission-buckets.ts food-images daily_images
 *
 *   # 실제 삭제 (EMPTY → DELETE)
 *   npx ts-node scripts/decommission-buckets.ts food-images daily_images --confirm
 */

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

// .env 파일 로드
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ 환경 변수가 설정되지 않았습니다:');
  console.error('   SUPABASE_URL:', SUPABASE_URL ? '✅' : '❌');
  console.error(
    '   SUPABASE_SERVICE_ROLE_KEY:',
    SUPABASE_SERVICE_ROLE_KEY ? '✅' : '❌',
  );
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const args = process.argv.slice(2);
const confirm = args.includes('--confirm');
const bucketNames = args.filter((a) => !a.startsWith('--'));

/**
 * 버킷 안의 객체 경로 목록을 (재귀적으로) 수집한다.
 */
async function listAllObjects(
  bucket: string,
  prefix = '',
): Promise<string[]> {
  const collected: string[] = [];
  const { data, error } = await supabase.storage.from(bucket).list(prefix, {
    limit: 1000,
  });

  if (error) {
    throw new Error(`[${bucket}] 객체 목록 조회 실패: ${error.message}`);
  }

  for (const entry of data || []) {
    const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    // 폴더(=id 없음)는 재귀 탐색, 파일은 수집
    if ((entry as any).id === null || (entry as any).id === undefined) {
      const nested = await listAllObjects(bucket, fullPath);
      collected.push(...nested);
    } else {
      collected.push(fullPath);
    }
  }

  return collected;
}

async function run() {
  if (bucketNames.length === 0) {
    console.error('❌ 삭제할 버킷 이름을 인자로 지정하세요.');
    console.error('   예) npx ts-node scripts/decommission-buckets.ts food-images daily_images');
    process.exit(1);
  }

  console.log('================================================================');
  console.log(' Supabase Storage 버킷 폐기 헬퍼');
  console.log(` 모드: ${confirm ? '⚠️  실제 삭제(--confirm)' : 'DRY-RUN (삭제 안 함)'}`);
  console.log(` 대상 버킷: ${bucketNames.join(', ')}`);
  console.log('================================================================\n');

  for (const bucket of bucketNames) {
    console.log(`📦 [${bucket}] 분석 중...`);

    let objects: string[];
    try {
      objects = await listAllObjects(bucket);
    } catch (e) {
      console.error(`   ❌ ${(e as Error).message}`);
      continue;
    }

    console.log(`   ℹ️  객체 ${objects.length}개 발견`);
    objects.slice(0, 20).forEach((p) => console.log(`      - ${p}`));
    if (objects.length > 20) {
      console.log(`      ... 외 ${objects.length - 20}개`);
    }

    if (!confirm) {
      console.log(`   🔍 DRY-RUN: 위 ${objects.length}개 객체와 버킷 '${bucket}'을 삭제할 예정 (실제로는 삭제하지 않음)\n`);
      continue;
    }

    // 실제 삭제: EMPTY → DELETE
    if (objects.length > 0) {
      const { error: rmError } = await supabase.storage
        .from(bucket)
        .remove(objects);
      if (rmError) {
        console.error(`   ❌ [${bucket}] 객체 삭제 실패: ${rmError.message}`);
        continue;
      }
      console.log(`   ✅ [${bucket}] 객체 ${objects.length}개 삭제(EMPTY) 완료`);
    }

    const { error: delError } = await supabase.storage.deleteBucket(bucket);
    if (delError) {
      console.error(`   ❌ [${bucket}] 버킷 삭제 실패: ${delError.message}`);
      continue;
    }
    console.log(`   ✅ [${bucket}] 버킷 삭제(DELETE) 완료\n`);
  }

  if (!confirm) {
    console.log('--------------------------------------------------------------');
    console.log('DRY-RUN 종료. 아무것도 삭제되지 않았습니다.');
    console.log('실제 삭제는 --confirm 플래그와 함께, 런북의 사전조건을 모두 충족한 뒤 수동으로 실행하세요.');
    console.log('--------------------------------------------------------------');
  } else {
    console.log('✨ 버킷 폐기 작업이 완료되었습니다.');
  }
}

run()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
