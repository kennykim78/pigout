/**
 * SQL 파일을 읽어 Supabase에 실행하는 스크립트
 */
import { createClient } from "@supabase/supabase-js";
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";

dotenv.config();

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function runSql(filePath: string) {
  try {
    const sql = fs.readFileSync(filePath, "utf-8");
    console.log(`Executing SQL from ${filePath}...`);

    // Supabase JS 클라이언트로는 직접 SQL 실행이 불가능할 수 있음 (RPC가 아니면)
    // 하지만 postgres 모듈을 따로 설치하지 않았다면...
    // 다행히 supabase-js에는rpc 호출 외에는 직접 쿼리 실행이 어려움.
    // 하지만 여기서는 간단히 'postgres' 패키지나 'pg'를 쓸 수 있는지 확인.

    // 이 환경에는 pg가 없을 수 있음.
    // 하지만 우리는 이미 supabase client가 있음.
    // 보통 마이그레이션은 Supabase Dashboard SQL Editor에서 하는게 정석이지만,
    // 여기서는 pg 연결을 시도하거나 rpc를 만들어야 함.

    // 대안: 그냥 Dashboard에서 복붙 실행하라고 안내?
    // 아니면 pg 패키지가 설치되어 있는지 확인?
    // package.json을 봤을 때 pg는 없었음.

    // 하지만 `exec_sql` 같은 RPC 함수가 미리 정의되어 있다면 가능.
    // 정의되어 있지 않다면 어려움.

    // 방법 변경: 사용자가 직접 실행하기 어려우므로,
    // 만약 pg 모듈이 없다면 설치해서 실행.

    console.log("SQL 내용:\n", sql);
    console.log("--------------------------------");
    console.log("이 SQL을 Supabase Dashboard > SQL Editor에서 실행해주세요.");
  } catch (e) {
    console.error("Error reading file:", e);
  }
}

const sqlFile = process.argv[2];
if (sqlFile) {
  runSql(sqlFile);
} else {
  console.log("Usage: npx ts-node src/scripts/run-sql.ts <sql-file-path>");
}
