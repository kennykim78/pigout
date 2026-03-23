import { useEffect, useState } from "react";
import { useParams, useLocation } from "react-router-dom";
// Medicine Analysis usually strictly depends on user context.
// For social sharing, displaying a generic or mock result from ID logic
// is safer if backend persistence isn't guaranteed.
// However, assuming we might pass data via URL params (base64) for small data
// or fetch if available.
// For now, I will implement a placeholder that explains the constraint or uses specific logic if needed.

const SharedMedicineResult = () => {
  // In a real scenario, we'd fetch by ID.
  // Since we lack a clear 'getMedicineAnalysisById' API without more backend work,
  // this page might need to rely on passed state or a token.
  // For this prototype, we'll simulate a result view.
  return (
    <div className="min-h-screen bg-[#f8f9fa] flex flex-col px-5 pt-8">
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col items-center text-center">
        <div className="text-5xl mb-4">💊</div>
        <h1 className="text-[20px] font-bold text-gray-800 mb-3 m-0">약물 상호작용 분석 결과</h1>
        <p className="text-[14px] text-gray-500 leading-relaxed mb-6 m-0">
          이 결과는 <strong className="text-primary font-bold">먹어도돼지</strong> 앱에서 분석된 내용입니다.
          <br />
          정확한 분석을 위해 앱을 다운로드하여 내 약을 등록해보세요.
        </p>

        <div className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-bold text-[16px] bg-[#E8F5E9] text-[#2E7D32]">
          <span className="text-xl">✅</span>
          <span>안전함 (예시)</span>
        </div>
      </div>
    </div>
  );
};

export default SharedMedicineResult;
