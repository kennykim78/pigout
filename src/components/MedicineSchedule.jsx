import React, { useMemo, useState, useRef, useEffect } from "react";
import "./MedicineSchedule.scss";

/**
 * 복용 시간표 - 타임라인 스타일 3-슬라이드 UI
 * - 아침/점심/저녁 시간대를 가로 스크롤(Snap) 형태로 표시
 * - 각 시간대 내에 타임라인 스타일로 약품 표시
 */
const MedicineSchedule = ({ medicines, onUpdateSchedule }) => {
  const scrollContainerRef = useRef(null);
  const [activeSlide, setActiveSlide] = useState(0);

  const timeSlots = [
    {
      key: "morning",
      label: "아침",
      icon: "🌅",
      time: "06:00 - 12:00",
      period: "기상 후 ~ 점심 전",
    },
    {
      key: "afternoon",
      label: "점심",
      icon: "☀️",
      time: "12:00 - 18:00",
      period: "점심 ~ 저녁 전",
    },
    {
      key: "evening",
      label: "저녁",
      icon: "🌙",
      time: "18:00 - 24:00",
      period: "저녁 식사 후 ~ 취침",
    },
  ];

  // 현재 시간에 맞는 시간대로 자동 스크롤 & activeSlide 설정
  useEffect(() => {
    const hour = new Date().getHours();
    let targetIndex = 2; // 저녁
    if (hour >= 6 && hour < 12) targetIndex = 0; // 아침
    else if (hour >= 12 && hour < 18) targetIndex = 1; // 점심

    setActiveSlide(targetIndex);

    if (scrollContainerRef.current) {
      const cardWidth = scrollContainerRef.current.offsetWidth * 0.85 + 16;
      scrollContainerRef.current.scrollTo({
        left: targetIndex * cardWidth,
        behavior: "smooth",
      });
    }
  }, []);

  // 스크롤 이벤트로 activeSlide 업데이트
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const cardWidth = container.offsetWidth * 0.85 + 16;
      const scrollLeft = container.scrollLeft;
      const newIndex = Math.round(scrollLeft / cardWidth);
      if (
        newIndex !== activeSlide &&
        newIndex >= 0 &&
        newIndex < timeSlots.length
      ) {
        setActiveSlide(newIndex);
      }
    };

    container.addEventListener("scroll", handleScroll);
    return () => container.removeEventListener("scroll", handleScroll);
  }, [activeSlide, timeSlots.length]);

  const [editingMedicine, setEditingMedicine] = useState(null);

  // 시간대별 약품 분류
  const schedule = useMemo(() => {
    if (!medicines || medicines.length === 0)
      return { morning: [], afternoon: [], evening: [] };

    const scheduleMap = { morning: [], afternoon: [], evening: [] };

    medicines.forEach((medicine) => {
      let aiScheduleInfo = null;
      if (medicine.qr_code_data) {
        try {
          const qrData =
            typeof medicine.qr_code_data === "string"
              ? JSON.parse(medicine.qr_code_data)
              : medicine.qr_code_data;
          aiScheduleInfo = qrData.aiScheduleInfo;
          if (!aiScheduleInfo && qrData.aiScheduleInfo)
            aiScheduleInfo = qrData.aiScheduleInfo;
        } catch (e) {}
      }

      if (aiScheduleInfo?.timeSlots?.length > 0) {
        aiScheduleInfo.timeSlots.forEach((slot) => {
          if (scheduleMap[slot]) scheduleMap[slot].push(medicine);
        });
        return;
      }

      const useMethod = (
        medicine.useMethodQesitm ||
        medicine.dosage ||
        medicine.frequency ||
        ""
      ).toLowerCase();
      const timesPerDayMatch =
        useMethod.match(/1일\s*(\d+)\s*회/) || useMethod.match(/(\d+)\s*회/);
      let timesPerDay = timesPerDayMatch ? parseInt(timesPerDayMatch[1]) : 2;

      const hasMorning =
        useMethod.includes("아침") || useMethod.includes("기상");
      const hasAfternoon =
        useMethod.includes("점심") || useMethod.includes("오후");
      const hasEvening =
        useMethod.includes("저녁") || useMethod.includes("취침");

      if (hasMorning || hasAfternoon || hasEvening) {
        if (hasMorning) scheduleMap.morning.push(medicine);
        if (hasAfternoon) scheduleMap.afternoon.push(medicine);
        if (hasEvening) scheduleMap.evening.push(medicine);
      } else {
        if (timesPerDay >= 3) {
          scheduleMap.morning.push(medicine);
          scheduleMap.afternoon.push(medicine);
          scheduleMap.evening.push(medicine);
        } else if (timesPerDay === 2) {
          scheduleMap.morning.push(medicine);
          scheduleMap.evening.push(medicine);
        } else {
          scheduleMap.morning.push(medicine);
        }
      }
    });

    return scheduleMap;
  }, [medicines]);

  const handleEditSchedule = (medicine) => {
    setEditingMedicine(medicine);
  };

  const handleSaveSchedule = async (medicine, newTimeSlots, dosage) => {
    if (!onUpdateSchedule) return;
    try {
      const frequency = `1일 ${newTimeSlots.length}회`;
      await onUpdateSchedule(medicine.id, {
        frequency,
        dosage,
        timeSlots: newTimeSlots,
      });
      setEditingMedicine(null);
    } catch (error) {
      alert("복용 시간대 수정 실패");
    }
  };

  const getDosage = (medicine) => {
    const useMethod = medicine.useMethodQesitm || medicine.dosage || "";
    const match =
      useMethod.match(/(\d+)\s*정/) ||
      useMethod.match(/(\d+)\s*회/) ||
      useMethod.match(/(\d+)\s*알/);
    return match ? `${match[1]}정` : "1정";
  };

  const hasAnyMedicines = medicines && medicines.length > 0;

  // 인디케이터 클릭 핸들러
  const handleIndicatorClick = (index) => {
    setActiveSlide(index);
    if (scrollContainerRef.current) {
      const cardWidth = scrollContainerRef.current.offsetWidth * 0.85 + 16;
      scrollContainerRef.current.scrollTo({
        left: index * cardWidth,
        behavior: "smooth",
      });
    }
  };

  return (
    <div className="medicine-schedule-container">
      <div className="schedule-header-main">
        <h3>⏰ 복용 시간표</h3>
      </div>

      {!hasAnyMedicines ? (
        <div className="empty-schedule">
          <p>약을 등록하면 시간표가 생성됩니다.</p>
        </div>
      ) : (
        <>
          <div className="schedule-scroller" ref={scrollContainerRef}>
            {timeSlots.map((slot, index) => {
              const slotMedicines = schedule[slot.key];
              const hasMeds = slotMedicines.length > 0;

              return (
                <div
                  key={slot.key}
                  className={`schedule-slide ${hasMeds ? "active" : ""} ${
                    activeSlide === index ? "current" : ""
                  }`}
                >
                  {/* 타임라인 헤더 */}
                  <div className="timeline-header">
                    <span className="timeline-icon">{slot.icon}</span>
                    <div className="timeline-info">
                      <span className="timeline-label">{slot.label}</span>
                      <span className="timeline-period">{slot.period}</span>
                    </div>
                    <span
                      className={`timeline-count ${hasMeds ? "has-items" : ""}`}
                    >
                      {slotMedicines.length}
                    </span>
                  </div>

                  {/* 타임라인 바디 */}
                  <div className="timeline-body">
                    {hasMeds ? (
                      <div className="timeline-content">
                        <div className="timeline-line"></div>
                        {slotMedicines.map((med, idx) => (
                          <div
                            key={idx}
                            className="timeline-med-item"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleEditSchedule(med);
                            }}
                          >
                            <div className="timeline-dot"></div>
                            <div className="med-info">
                              <span className="med-name">
                                {med.itemName || med.name}
                              </span>
                              <span className="med-dose">{getDosage(med)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="empty-slot-msg">
                        <span className="empty-icon">💤</span>
                        <span>이 시간대에 복용할 약이 없어요</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div className="schedule-spacer"></div>
          </div>

          {/* 슬라이드 인디케이터 */}
          <div className="slide-indicator">
            {timeSlots.map((slot, index) => (
              <button
                key={slot.key}
                className={`indicator-dot ${
                  activeSlide === index ? "active" : ""
                }`}
                onClick={() => handleIndicatorClick(index)}
                aria-label={slot.label}
              />
            ))}
          </div>
        </>
      )}

      {/* 복용 시간대 수정 모달 */}
      {editingMedicine && (
        <MedicineScheduleEditor
          medicine={editingMedicine}
          timeSlots={timeSlots}
          currentSchedule={schedule}
          onSave={handleSaveSchedule}
          onCancel={() => setEditingMedicine(null)}
        />
      )}
    </div>
  );
};

// 모달 컴포넌트 (기존 로직 유지)
const MedicineScheduleEditor = ({
  medicine,
  timeSlots,
  currentSchedule,
  onSave,
  onCancel,
}) => {
  const getCurrentTimeSlots = () => {
    const slots = [];
    Object.keys(currentSchedule).forEach((slotKey) => {
      if (currentSchedule[slotKey].some((m) => m.id === medicine.id))
        slots.push(slotKey);
    });
    return slots;
  };

  const [selectedSlots, setSelectedSlots] = useState(getCurrentTimeSlots());
  const [dosage, setDosage] = useState(medicine.dosage || "1정");

  const toggleTimeSlot = (slotKey) => {
    setSelectedSlots((prev) =>
      prev.includes(slotKey)
        ? prev.filter((s) => s !== slotKey)
        : [...prev, slotKey]
    );
  };

  return (
    <div className="schedule-editor-overlay" onClick={onCancel}>
      <div
        className="schedule-editor-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="schedule-editor-header">
          <h3>⏰ 복용 스케줄 수정</h3>
          <button onClick={onCancel}>✕</button>
        </div>
        <div className="schedule-editor-body">
          <div className="schedule-editor-medicine">
            <p className="med-title">💊 {medicine.itemName || medicine.name}</p>
          </div>
          <div className="schedule-editor-section">
            <label>복용 시간대 선택</label>
            <div className="schedule-editor-slots">
              {timeSlots.map((slot) => (
                <div
                  key={slot.key}
                  className={`schedule-editor-slot ${
                    selectedSlots.includes(slot.key) ? "selected" : ""
                  }`}
                  onClick={() => toggleTimeSlot(slot.key)}
                >
                  <span className="slot-icon">{slot.icon}</span>
                  <span className="slot-label">{slot.label}</span>
                  <span className="slot-time">{slot.time}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="schedule-editor-section">
            <label>1회 복용량</label>
            <input
              className="schedule-editor-input"
              value={dosage}
              onChange={(e) => setDosage(e.target.value)}
              placeholder="예: 1정"
            />
          </div>
        </div>
        <div className="schedule-editor-footer">
          <button
            className="schedule-editor-btn schedule-editor-btn-cancel"
            onClick={onCancel}
          >
            취소
          </button>
          <button
            className="schedule-editor-btn schedule-editor-btn-save"
            onClick={() => onSave(medicine, selectedSlots, dosage)}
          >
            저장하기
          </button>
        </div>
      </div>
    </div>
  );
};

export default MedicineSchedule;
