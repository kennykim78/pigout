import { useState, useEffect } from "react";
import * as adminApi from "../../services/adminApi";
import "./AdminDeepAnalysis.scss";

function AdminDeepAnalysis() {
  const [caches, setCaches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [stats, setStats] = useState({ total: 0, totalHits: 0, expired: 0 });
  const [selectedCache, setSelectedCache] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [editData, setEditData] = useState({});
  const [activeSection, setActiveSection] = useState("summary");
  const [selectedIds, setSelectedIds] = useState([]);
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [analysisMode, setAnalysisMode] = useState("all"); // all, quick-ai, full

  useEffect(() => {
    loadCaches();
  }, [analysisMode]);

  const loadCaches = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getAnalysisCache(searchTerm);
      let cacheList = data.caches || [];

      // 분석 모드 필터
      if (analysisMode !== "all") {
        cacheList = cacheList.filter((c) => c.analysis_mode === analysisMode);
      }

      setCaches(cacheList);

      const now = new Date();
      setStats({
        total: cacheList.length,
        totalHits: cacheList.reduce(
          (acc, curr) => acc + (curr.hit_count || 0),
          0
        ),
        expired: cacheList.filter((c) => new Date(c.expires_at) < now).length,
      });
      setLoading(false);
    } catch (error) {
      console.error("캐시 로드 실패:", error);
      setCaches([]);
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    loadCaches();
  };

  const handleViewDetail = (cache) => {
    setSelectedCache(cache);
    // quick-ai 모드는 다른 데이터 구조를 가질 수 있음
    const analysisData = cache.detailed_analysis ||
      cache.quick_analysis || {
        summary: cache.summary || "",
        pros: cache.pros || [],
        cons: cache.cons || [],
        score: cache.score,
      };
    setEditData(analysisData);
    setEditMode(false);
    setActiveSection("summary");
  };

  const handleEditToggle = () => {
    setEditMode(!editMode);
  };

  const handleSectionChange = (section, value) => {
    setEditData((prev) => ({ ...prev, [section]: value }));
  };

  const handleSave = async () => {
    if (!selectedCache) return;
    try {
      await adminApi.updateAnalysisCache(selectedCache.id, {
        detailed_analysis: editData,
      });
      alert("저장 완료");
      loadCaches();
      setEditMode(false);
    } catch (error) {
      console.error("저장 실패:", error);
      alert("저장 실패: " + error.message);
    }
  };

  const handleDeleteCache = async (id) => {
    if (!confirm("이 분석 캐시를 삭제하시겠습니까?")) return;
    try {
      await adminApi.deleteAnalysisCache(id);
      alert("삭제 완료");
      loadCaches();
      setSelectedCache(null);
    } catch (error) {
      console.error("삭제 실패:", error);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return alert("선택된 항목이 없습니다.");
    if (!confirm(`선택한 ${selectedIds.length}개 항목을 삭제하시겠습니까?`))
      return;
    try {
      await adminApi.bulkDeleteAnalysisCache(selectedIds);
      alert("선택 삭제 완료");
      setSelectedIds([]);
      loadCaches();
    } catch (error) {
      console.error("선택 삭제 실패:", error);
    }
  };

  const handleClearExpired = async () => {
    if (!confirm(`만료된 ${stats.expired}개 캐시를 삭제하시겠습니까?`)) return;
    try {
      await adminApi.clearExpiredAnalysisCache();
      alert("만료 캐시 삭제 완료");
      loadCaches();
    } catch (error) {
      console.error("삭제 실패:", error);
    }
  };

  const handleClearAll = async () => {
    if (
      !confirm(
        "⚠️ 모든 분석 캐시를 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다."
      )
    )
      return;
    try {
      await adminApi.clearAllAnalysisCache();
      alert("전체 캐시 삭제 완료");
      loadCaches();
    } catch (error) {
      console.error("전체 삭제 실패:", error);
    }
  };

  const toggleSelectItem = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === sortedCaches.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(sortedCaches.map((c) => c.id));
    }
  };

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleString("ko-KR", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

  const isExpired = (expiresAt) => new Date(expiresAt) < new Date();

  const getScoreColor = (score) => {
    if (score >= 80) return "green";
    if (score >= 60) return "yellow";
    if (score >= 40) return "orange";
    return "red";
  };

  const getModeLabel = (mode) => {
    const labels = { "quick-ai": "빠른분석", full: "심화분석" };
    return labels[mode] || mode || "알 수 없음";
  };

  const filteredCaches = caches.filter((cache) => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      cache.food_name?.toLowerCase().includes(search) ||
      cache.diseases?.some((d) => d.toLowerCase().includes(search))
    );
  });

  const sortedCaches = [...filteredCaches].sort((a, b) => {
    let aVal, bVal;
    switch (sortBy) {
      case "hit_count":
        aVal = a.hit_count || 0;
        bVal = b.hit_count || 0;
        break;
      case "score":
        aVal = a.score || 0;
        bVal = b.score || 0;
        break;
      case "created_at":
        aVal = new Date(a.created_at).getTime();
        bVal = new Date(b.created_at).getTime();
        break;
      case "food_name":
        aVal = a.food_name || "";
        bVal = b.food_name || "";
        return sortOrder === "asc"
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      default:
        aVal = new Date(a.created_at).getTime();
        bVal = new Date(b.created_at).getTime();
    }
    return sortOrder === "asc" ? aVal - bVal : bVal - aVal;
  });

  const sections = [
    { key: "summary", label: "📝 종합분석", icon: "📝" },
    { key: "pros", label: "👍 장점", icon: "👍" },
    { key: "cons", label: "👎 단점", icon: "👎" },
    { key: "nutrition", label: "🥗 영양성분", icon: "🥗" },
    { key: "recipe", label: "🍳 레시피", icon: "🍳" },
    { key: "alternatives", label: "🔄 대체음식", icon: "🔄" },
    { key: "medicalAnalysis", label: "💊 약물상호작용", icon: "💊" },
  ];

  const renderSectionContent = () => {
    if (!selectedCache) return null;

    // quick-ai와 full 분석 모드에 따라 데이터 소스 결정
    const rawData =
      selectedCache.detailed_analysis || selectedCache.quick_analysis || {};
    const data = editMode ? editData : rawData;

    // quick-ai 모드용 간소화된 데이터 처리
    const isQuickMode = selectedCache.analysis_mode === "quick-ai";
    const summaryText =
      data.summary || data.expertAdvice || selectedCache.summary || "-";
    const prosArray = data.pros || selectedCache.pros || [];
    const consArray = data.cons || selectedCache.cons || [];

    switch (activeSection) {
      case "summary":
        return (
          <div className="section-content">
            <div className="field">
              <label>종합 분석</label>
              {editMode ? (
                <textarea
                  value={data.summary || summaryText}
                  onChange={(e) =>
                    handleSectionChange("summary", e.target.value)
                  }
                  rows={4}
                />
              ) : (
                <p>{summaryText}</p>
              )}
            </div>
            {!isQuickMode && (
              <div className="field">
                <label>전문가 조언</label>
                {editMode ? (
                  <textarea
                    value={data.expertAdvice || ""}
                    onChange={(e) =>
                      handleSectionChange("expertAdvice", e.target.value)
                    }
                    rows={4}
                  />
                ) : (
                  <p>{data.expertAdvice || "-"}</p>
                )}
              </div>
            )}
          </div>
        );

      case "pros":
        return (
          <div className="section-content">
            <div className="tag-list">
              {(editMode ? editData.pros : prosArray)?.length > 0 ? (
                (editMode ? editData.pros : prosArray).map((p, i) => (
                  <span key={i} className="tag positive">
                    {editMode ? (
                      <input
                        value={p}
                        onChange={(e) => {
                          const newPros = [...(editData.pros || [])];
                          newPros[i] = e.target.value;
                          handleSectionChange("pros", newPros);
                        }}
                      />
                    ) : (
                      p
                    )}
                  </span>
                ))
              ) : (
                <span className="empty">장점 정보 없음</span>
              )}
            </div>
          </div>
        );

      case "cons":
        return (
          <div className="section-content">
            <div className="tag-list">
              {(editMode ? editData.cons : consArray)?.length > 0 ? (
                (editMode ? editData.cons : consArray).map((c, i) => (
                  <span key={i} className="tag negative">
                    {editMode ? (
                      <input
                        value={c}
                        onChange={(e) => {
                          const newCons = [...(editData.cons || [])];
                          newCons[i] = e.target.value;
                          handleSectionChange("cons", newCons);
                        }}
                      />
                    ) : (
                      c
                    )}
                  </span>
                ))
              ) : (
                <span className="empty">단점 정보 없음</span>
              )}
            </div>
          </div>
        );

      case "nutrition":
      case "recipe":
      case "alternatives":
      case "medicalAnalysis":
        const sectionData = data[activeSection];
        return (
          <div className="section-content">
            {editMode ? (
              <textarea
                className="json-editor"
                value={JSON.stringify(sectionData, null, 2) || "{}"}
                onChange={(e) => {
                  try {
                    handleSectionChange(
                      activeSection,
                      JSON.parse(e.target.value)
                    );
                  } catch {}
                }}
                rows={15}
              />
            ) : (
              <pre className="json-viewer">
                {JSON.stringify(sectionData, null, 2) || "데이터 없음"}
              </pre>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="admin-deep-analysis">
      <div className="page-header">
        <div className="header-left">
          <h1>🔬 심화분석 관리</h1>
          <span className="total-count">총 {stats.total}건</span>
        </div>
        <div className="header-actions">
          {selectedIds.length > 0 && (
            <button className="bulk-delete-btn" onClick={handleBulkDelete}>
              🗑️ 선택 삭제 ({selectedIds.length})
            </button>
          )}
          <button
            className="clear-btn"
            onClick={handleClearExpired}
            disabled={stats.expired === 0}
          >
            🧹 만료 캐시 정리 ({stats.expired})
          </button>
          <button className="danger-btn" onClick={handleClearAll}>
            🗑️ 전체 삭제
          </button>
        </div>
      </div>

      <p className="description">
        빠른분석(Result01) 및 심화분석(Result02) 결과를 통합 관리합니다. 섹션별
        수정이 가능합니다.
      </p>

      {/* 필터 및 검색 */}
      <div className="filter-bar">
        <div className="mode-filter">
          <button
            className={analysisMode === "all" ? "active" : ""}
            onClick={() => setAnalysisMode("all")}
          >
            전체
          </button>
          <button
            className={analysisMode === "quick-ai" ? "active" : ""}
            onClick={() => setAnalysisMode("quick-ai")}
          >
            빠른분석
          </button>
          <button
            className={analysisMode === "full" ? "active" : ""}
            onClick={() => setAnalysisMode("full")}
          >
            심화분석
          </button>
        </div>

        <form className="search-form" onSubmit={handleSearch}>
          <input
            type="text"
            placeholder="음식명, 질병 검색..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <button type="submit">검색</button>
        </form>

        <div className="sort-controls">
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="created_at">생성일</option>
            <option value="hit_count">히트수</option>
            <option value="score">점수</option>
            <option value="food_name">음식명</option>
          </select>
          <button
            className="sort-order-btn"
            onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
          >
            {sortOrder === "asc" ? "↑" : "↓"}
          </button>
        </div>
      </div>

      {/* 통계 */}
      <div className="stats-bar">
        <div className="stat">
          <span className="value">{stats.total}</span>
          <span className="label">전체 캐시</span>
        </div>
        <div className="stat">
          <span className="value">{stats.totalHits.toLocaleString()}</span>
          <span className="label">총 히트</span>
        </div>
        <div className="stat warning">
          <span className="value">{stats.expired}</span>
          <span className="label">만료됨</span>
        </div>
      </div>

      {loading ? (
        <div className="loading">로딩 중...</div>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th className="checkbox-col">
                  <input
                    type="checkbox"
                    checked={
                      selectedIds.length === sortedCaches.length &&
                      sortedCaches.length > 0
                    }
                    onChange={toggleSelectAll}
                  />
                </th>
                <th>음식</th>
                <th>점수</th>
                <th>모드</th>
                <th>질병</th>
                <th>히트</th>
                <th>만료일</th>
                <th>액션</th>
              </tr>
            </thead>
            <tbody>
              {sortedCaches.map((cache) => (
                <tr
                  key={cache.id}
                  className={isExpired(cache.expires_at) ? "expired" : ""}
                >
                  <td className="checkbox-col">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(cache.id)}
                      onChange={() => toggleSelectItem(cache.id)}
                    />
                  </td>
                  <td className="food-name">{cache.food_name}</td>
                  <td>
                    <span
                      className={`score-badge ${getScoreColor(cache.score)}`}
                    >
                      {cache.score}
                    </span>
                  </td>
                  <td>
                    <span className={`mode-badge ${cache.analysis_mode}`}>
                      {getModeLabel(cache.analysis_mode)}
                    </span>
                  </td>
                  <td className="diseases">
                    {cache.diseases?.slice(0, 2).join(", ") || "-"}
                  </td>
                  <td>{cache.hit_count || 0}</td>
                  <td
                    className={
                      isExpired(cache.expires_at) ? "expired-text" : ""
                    }
                  >
                    {formatDate(cache.expires_at)}
                  </td>
                  <td className="actions">
                    <button
                      className="view-btn"
                      onClick={() => handleViewDetail(cache)}
                    >
                      상세
                    </button>
                    <button
                      className="delete-btn"
                      onClick={() => handleDeleteCache(cache.id)}
                    >
                      삭제
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 상세 모달 */}
      {selectedCache && (
        <div className="modal-overlay" onClick={() => setSelectedCache(null)}>
          <div
            className="modal-content large"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>🔬 {selectedCache.food_name} 분석 상세</h2>
              <div className="header-actions">
                <button
                  className={`edit-toggle ${editMode ? "active" : ""}`}
                  onClick={handleEditToggle}
                >
                  {editMode ? "✏️ 편집 중" : "✏️ 수정"}
                </button>
                <button
                  className="close-btn"
                  onClick={() => setSelectedCache(null)}
                >
                  ×
                </button>
              </div>
            </div>

            {/* 기본 정보 */}
            <div className="cache-info-bar">
              <span>
                점수:{" "}
                <strong className={getScoreColor(selectedCache.score)}>
                  {selectedCache.score}
                </strong>
              </span>
              <span>모드: {getModeLabel(selectedCache.analysis_mode)}</span>
              <span>히트: {selectedCache.hit_count}</span>
              <span>생성: {formatDate(selectedCache.created_at)}</span>
            </div>

            {/* 섹션 탭 */}
            <div className="section-tabs">
              {sections.map((s) => (
                <button
                  key={s.key}
                  className={activeSection === s.key ? "active" : ""}
                  onClick={() => setActiveSection(s.key)}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="modal-body">{renderSectionContent()}</div>

            <div className="modal-footer">
              {editMode && (
                <button className="save-btn" onClick={handleSave}>
                  💾 저장
                </button>
              )}
              <button
                className="delete-btn"
                onClick={() => handleDeleteCache(selectedCache.id)}
              >
                삭제
              </button>
              <button
                className="cancel-btn"
                onClick={() => setSelectedCache(null)}
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDeepAnalysis;
