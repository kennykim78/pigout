import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

const SharedMedicineResult = () => {
  return (
    <div className="min-h-screen bg-surface-container-low flex flex-col px-5 pt-8 font-body">
      <div className="bg-surface-container-lowest rounded-3xl p-8 shadow-sm border border-outline-variant/10 flex flex-col items-center text-center gap-4">
        <div className="w-20 h-20 rounded-full bg-secondary-fixed flex items-center justify-center">
          <span
            className="material-symbols-outlined text-secondary text-[40px]"
            style={{ fontVariationSettings: "'FILL' 1" }}
          >
            medication
          </span>
        </div>
        <h1 className="text-[22px] font-bold text-on-surface">
          약물 상호작용 분석 결과
        </h1>
        <p className="text-[15px] text-on-surface-variant leading-relaxed">
          이 결과는{" "}
          <strong className="text-secondary font-bold">체크약</strong> 앱에서
          분석된 내용입니다.
          <br />
          정확한 분석을 위해 앱을 다운로드하여 내 약을 등록해보세요.
        </p>

        <div className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-bold text-[16px] bg-tertiary-fixed text-on-tertiary-fixed mt-2">
          <span
            className="material-symbols-outlined text-[24px]"
            style={{ fontVariationSettings: "'FILL' 1" }}
          >
            verified
          </span>
          <span>공유된 분석 결과</span>
        </div>

        <p className="text-[13px] text-on-surface-variant/60 mt-4">
          실제 결과를 보시려면 체크약 앱에서 확인해주세요.
        </p>
      </div>
    </div>
  );
};

export default SharedMedicineResult;
