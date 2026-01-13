import { useState, useEffect } from "react";
import * as adminApi from "../../services/adminApi";
import "./AdminMedicineCache.scss";

function AdminMedicineCache() {
  const [searchCaches, setSearchCaches] = useState([]);
  const [analysisCaches, setAnalysisCaches] = useState([]);
  const [activeTab, setActiveTab] = useState("search");
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState("hit_count");
  const [sortOrder, setSortOrder] = useState("desc");

  useEffect(() => {
    loadCaches();
  }, [activeTab]);

  const loadCaches = async () => {
    setLoading(true);
    try {
      if (activeTab === "search") {
        const data = await adminApi.getMedicineCache();
        setSearchCaches(data.caches || []);
      } else {
        const data = await adminApi.getMedicineAnalysisCache();
        setAnalysisCaches(data.caches || []);
      }
      setLoading(false);
    } catch (error) {
      console.error("캐시 로드 실패:", error);
      setSearchCaches([]);
      setAnalysisCaches([]);
      setLoading(false);
    }
  };

  const [selectedCache, setSelectedCache] = useState(null);

  const handleDeleteCache = async (cacheId) => {
    if (!confirm("이 캐시를 삭제하시겠습니까?")) return;
    try {
      await adminApi.deleteMedicineCache(cacheId);
      alert("캐시 삭제 완료");
      loadCaches();
      setSelectedCache(null);
    } catch (error) {
      console.error("삭제 실패:", error);
    }
  };

  const handleViewDetail = (cache) => {
    setSelectedCache(cache);
  };

  // ... (handleClearAll handlers remain the same)

  const handleClearAllMedicine = async () => {
    if (
      !confirm(
        "⚠️ 모든 의약품 검색 캐시를 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다."
      )
    )
      return;
    try {
      await adminApi.clearAllMedicineCache();
      alert("의약품 캐시 전체 삭제 완료");
      loadCaches();
    } catch (error) {
      console.error("전체 삭제 실패:", error);
    }
  };

  const handleClearAllMedicineAnalysis = async () => {
    if (
      !confirm(
        "⚠️ 모든 약물 분석 캐시를 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다."
      )
    )
      return;
    try {
      await adminApi.clearAllMedicineAnalysisCache();
      alert("약물 분석 캐시 전체 삭제 완료");
      loadCaches();
    } catch (error) {
      console.error("전체 삭제 실패:", error);
    }
  };

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleDateString("ko-KR");

  const getSourceColor = (source) => {
    const colors = {
      e약은요: "blue",
      의약품허가: "purple",
      건강기능식품: "green",
      AI생성: "pink",
    };
    return colors[source] || "gray";
  };

  const filteredSearchCaches = searchCaches.filter(
    (c) =>
      !searchTerm ||
      c.search_keyword.toLowerCase().includes(searchTerm.toLowerCase())
  );
  const filteredAnalysisCaches = analysisCaches.filter(
    (c) =>
      !searchTerm ||
      c.medicine_ids.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // 정렬 로직
  const sortData = (data) => {
    return [...data].sort((a, b) => {
      let aVal, bVal;
      switch (sortBy) {
        case "hit_count":
          aVal = a.hit_count || 0;
          bVal = b.hit_count || 0;
          break;
        case "created_at":
          aVal = new Date(a.created_at).getTime();
          bVal = new Date(b.created_at).getTime();
          break;
        case "search_keyword":
          aVal = a.search_keyword || a.medicine_ids || "";
          bVal = b.search_keyword || b.medicine_ids || "";
          return sortOrder === "asc"
            ? aVal.localeCompare(bVal)
            : bVal.localeCompare(aVal);
        default:
          aVal = a.hit_count || 0;
          bVal = b.hit_count || 0;
      }
      return sortOrder === "asc" ? aVal - bVal : bVal - aVal;
    });
  };

  const sortedSearchCaches = sortData(filteredSearchCaches);
  const sortedAnalysisCaches = sortData(filteredAnalysisCaches);

  return (
    <div className="admin-medicine-cache">
      <div className="page-header">
        <h1>💊 의약품 캐시</h1>
        <div className="header-actions">
          <button
            className="danger-btn"
            onClick={
              activeTab === "search"
                ? handleClearAllMedicine
                : handleClearAllMedicineAnalysis
            }
          >
            🗑️ 전체 삭제
          </button>
        </div>
      </div>

      <div className="tabs">
        <button
          className={activeTab === "search" ? "active" : ""}
          onClick={() => setActiveTab("search")}
        >
          검색 캐시
        </button>
        <button
          className={activeTab === "analysis" ? "active" : ""}
          onClick={() => setActiveTab("analysis")}
        >
          분석 캐시
        </button>
      </div>

      <p className="description">
        {activeTab === "search"
          ? "의약품 검색 결과를 캐싱하여 API 호출을 절약합니다."
          : "약물 상호작용 분석 결과 캐시입니다. (MedicineAnalysis)"}
      </p>

      <div className="search-section">
        <input
          type="text"
          placeholder={
            activeTab === "search" ? "검색 키워드 검색..." : "약물명 검색..."
          }
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        <div className="sort-controls">
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="hit_count">히트 수</option>
            <option value="created_at">생성일</option>
            <option value="search_keyword">검색어/약물명</option>
          </select>
          <button
            className="sort-order-btn"
            onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
          >
            {sortOrder === "asc" ? "↑ 오름차순" : "↓ 내림차순"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="loading">로딩 중...</div>
      ) : activeTab === "search" ? (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>검색 키워드</th>
                <th>결과 수</th>
                <th>출처</th>
                <th>히트</th>
                <th>만료일</th>
                <th>액션</th>
              </tr>
            </thead>
            <tbody>
              {sortedSearchCaches.map((cache) => (
                <tr key={cache.id}>
                  <td className="keyword">{cache.search_keyword}</td>
                  <td>{cache.result_count}개</td>
                  <td>
                    <span
                      className={`source-badge ${getSourceColor(cache.source)}`}
                    >
                      {cache.source}
                    </span>
                  </td>
                  <td>{cache.hit_count}회</td>
                  <td>{formatDate(cache.expires_at)}</td>
                  <td>
                    <div
                      className="actions"
                      style={{ display: "flex", gap: "8px" }}
                    >
                      <button
                        onClick={() => handleViewDetail(cache)}
                        className="view-btn"
                        style={{
                          padding: "5px 12px",
                          background: "rgba(59, 130, 246, 0.2)",
                          border: "none",
                          border_radius: "6px",
                          color: "#60a5fa",
                          fontSize: "0.75rem",
                          cursor: "pointer",
                        }}
                      >
                        상세
                      </button>
                      <button
                        onClick={() => handleDeleteCache(cache.id)}
                        className="delete-btn"
                      >
                        삭제
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="cache-list">
          {sortedAnalysisCaches.map((cache) => (
            <div key={cache.id} className="cache-card">
              <div className="card-header">
                <h3>약물 조합 분석</h3>
                <span className="meta">
                  {cache.age}세 / {cache.gender === "male" ? "남" : "여"}
                </span>
              </div>
              <p className="medicines">{cache.medicine_ids}</p>
              <div className="card-footer">
                <span>생성: {formatDate(cache.created_at)}</span>
                <div
                  className="actions"
                  style={{ display: "flex", gap: "8px" }}
                >
                  <button
                    onClick={() => handleViewDetail(cache)}
                    style={{
                      padding: "5px 12px",
                      background: "rgba(59, 130, 246, 0.2)",
                      border: "none",
                      borderRadius: "6px",
                      color: "#60a5fa",
                      fontSize: "0.75rem",
                      cursor: "pointer",
                    }}
                  >
                    상세
                  </button>
                  <button onClick={() => handleDeleteCache(cache.id)}>
                    삭제
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedCache && (
        <div className="modal-overlay" onClick={() => setSelectedCache(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>💊 의약품 캐시 상세</h2>
              <button
                className="close-btn"
                onClick={() => setSelectedCache(null)}
              >
                ×
              </button>
            </div>
            <div className="modal-body">
              {activeTab === "search" ? (
                <>
                  <div className="info-item" style={{ marginBottom: "15px" }}>
                    <label
                      style={{
                        display: "block",
                        color: "rgba(255,255,255,0.5)",
                        fontSize: "0.8rem",
                      }}
                    >
                      검색 키워드
                    </label>
                    <span style={{ fontSize: "1.1rem", color: "#22d3ee" }}>
                      {selectedCache.search_keyword}
                    </span>
                  </div>
                  <div className="section">
                    <h4
                      style={{
                        marginBottom: "10px",
                        color: "rgba(255,255,255,0.7)",
                      }}
                    >
                      검색 결과 (JSON)
                    </h4>
                    <pre
                      className="json-viewer"
                      style={{
                        background: "rgba(0,0,0,0.3)",
                        padding: "12px",
                        borderRadius: "8px",
                        fontSize: "0.8rem",
                        maxHeight: "400px",
                        overflowY: "auto",
                        whiteSpace: "pre-wrap",
                      }}
                    >
                      {JSON.stringify(selectedCache.result_json, null, 2)}
                    </pre>
                  </div>
                </>
              ) : (
                <>
                  <div
                    className="info-grid"
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "15px",
                      marginBottom: "20px",
                    }}
                  >
                    <div className="info-item">
                      <label
                        style={{
                          display: "block",
                          color: "rgba(255,255,255,0.5)",
                          fontSize: "0.8rem",
                        }}
                      >
                        약물 조합
                      </label>
                      <span>{selectedCache.medicine_ids}</span>
                    </div>
                    <div className="info-item">
                      <label
                        style={{
                          display: "block",
                          color: "rgba(255,255,255,0.5)",
                          fontSize: "0.8rem",
                        }}
                      >
                        정보
                      </label>
                      <span>
                        {selectedCache.age}세 /{" "}
                        {selectedCache.gender === "male" ? "남성" : "여성"}
                      </span>
                    </div>
                  </div>
                  <div className="section">
                    <h4
                      style={{
                        marginBottom: "10px",
                        color: "rgba(255,255,255,0.7)",
                      }}
                    >
                      분석 결과 (JSON)
                    </h4>
                    <pre
                      className="json-viewer"
                      style={{
                        background: "rgba(0,0,0,0.3)",
                        padding: "12px",
                        borderRadius: "8px",
                        fontSize: "0.8rem",
                        maxHeight: "400px",
                        overflowY: "auto",
                        whiteSpace: "pre-wrap",
                      }}
                    >
                      {JSON.stringify(selectedCache.analysis_result, null, 2)}
                    </pre>
                  </div>
                </>
              )}
            </div>
            <div className="modal-footer">
              <button
                onClick={() => setSelectedCache(null)}
                className="cancel-btn"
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

export default AdminMedicineCache;
