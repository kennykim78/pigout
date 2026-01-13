import { useState, useEffect } from "react";
import * as adminApi from "../../services/adminApi";
import "./AdminFoodAnalysis.scss";

function AdminFoodAnalysis() {
  const [analyses, setAnalyses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedAnalysis, setSelectedAnalysis] = useState(null);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
  });

  useEffect(() => {
    loadAnalyses();
  }, [pagination.page]);

  const loadAnalyses = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getFoodAnalysis(
        pagination.page,
        pagination.limit,
        searchTerm
      );
      setAnalyses(data.analyses || []);
      setPagination((prev) => ({ ...prev, total: data.total || 0 }));
      setLoading(false);
    } catch (error) {
      console.error("분석 기록 로드 실패:", error);
      setAnalyses([]);
      setLoading(false);
    }
  };

  const handleViewAnalysis = (analysis) => {
    setSelectedAnalysis(analysis);
  };

  const handleDeleteAnalysis = async (analysisId) => {
    if (!confirm("이 분석 기록을 삭제하시겠습니까?")) return;
    try {
      await adminApi.deleteFoodAnalysis(analysisId);
      alert("분석 기록 삭제 완료");
      loadAnalyses();
    } catch (error) {
      console.error("삭제 실패:", error);
    }
  };

  const handleClearAll = async () => {
    if (
      !confirm(
        "⚠️ 모든 분석 기록을 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다."
      )
    )
      return;
    try {
      await adminApi.clearAllFoodAnalysis();
      alert("전체 분석 기록 삭제 완료");
      loadAnalyses();
    } catch (error) {
      console.error("전체 삭제 실패:", error);
    }
  };

  const closeModal = () => setSelectedAnalysis(null);

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleString("ko-KR", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

  const getScoreColor = (score) => {
    if (score >= 80) return "green";
    if (score >= 60) return "yellow";
    if (score >= 40) return "orange";
    return "red";
  };

  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");

  const filteredAnalyses = analyses.filter((a) => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    const nickname = a.users?.nickname || "";
    return (
      a.food_name.toLowerCase().includes(search) ||
      nickname.toLowerCase().includes(search) ||
      (a.diseases && a.diseases.some((d) => d.toLowerCase().includes(search)))
    );
  });

  const sortedAnalyses = [...filteredAnalyses].sort((a, b) => {
    let aVal, bVal;
    switch (sortBy) {
      case "created_at":
        aVal = new Date(a.created_at).getTime();
        bVal = new Date(b.created_at).getTime();
        break;
      case "score":
        aVal = a.score || 0;
        bVal = b.score || 0;
        break;
      case "food_name":
        aVal = a.food_name || "";
        bVal = b.food_name || "";
        return sortOrder === "asc"
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      case "nickname":
        aVal = a.users?.nickname || "";
        bVal = b.users?.nickname || "";
        return sortOrder === "asc"
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      default:
        aVal = new Date(a.created_at).getTime();
        bVal = new Date(b.created_at).getTime();
    }
    return sortOrder === "asc" ? aVal - bVal : bVal - aVal;
  });

  return (
    <div className="admin-food-analysis">
      <div className="page-header">
        <div className="header-left">
          <h1>📈 분석 기록</h1>
          <span className="total-count">
            총 {pagination.total.toLocaleString()}건
          </span>
        </div>
        <button className="danger-btn" onClick={handleClearAll}>
          🗑️ 전체 삭제
        </button>
      </div>

      <p className="description">
        사용자별 음식 분석 히스토리입니다. 질병, 약물, 연령대별 맞춤 분석 결과를
        관리합니다.
      </p>

      <div className="search-section">
        <input
          type="text"
          placeholder="음식명, 사용자, 질병 검색..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        <div className="sort-controls">
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="created_at">분석일</option>
            <option value="score">점수</option>
            <option value="food_name">음식명</option>
            <option value="nickname">사용자</option>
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
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>사용자</th>
                <th>음식</th>
                <th>점수</th>
                <th>질병</th>
                <th>약물</th>
                <th>연령/성별</th>
                <th>출처</th>
                <th>분석일</th>
                <th>액션</th>
              </tr>
            </thead>
            <tbody>
              {sortedAnalyses.map((analysis) => (
                <tr key={analysis.id}>
                  <td className="user">{analysis.users?.nickname || "익명"}</td>
                  <td className="food-name">{analysis.food_name}</td>
                  <td>
                    <span
                      className={`score-badge ${getScoreColor(analysis.score)}`}
                    >
                      {analysis.score}
                    </span>
                  </td>
                  <td className="diseases">
                    {analysis.diseases && analysis.diseases.length > 0
                      ? analysis.diseases.join(", ")
                      : "-"}
                  </td>
                  <td className="medicines">
                    {analysis.medicines && analysis.medicines.length > 0
                      ? analysis.medicines.join(", ")
                      : "-"}
                  </td>
                  <td className="age-gender">
                    {analysis.age_group} /{" "}
                    {analysis.gender === "male" ? "남" : "여"}
                  </td>
                  <td>
                    <span
                      className={
                        analysis.is_from_food_rules
                          ? "source-rule"
                          : "source-ai"
                      }
                    >
                      {analysis.is_from_food_rules ? "룰베이스" : "AI"}
                    </span>
                  </td>
                  <td className="date">{formatDate(analysis.created_at)}</td>
                  <td className="actions">
                    <button
                      className="view-btn"
                      onClick={() => handleViewAnalysis(analysis)}
                    >
                      상세
                    </button>
                    <button
                      onClick={() => handleDeleteAnalysis(analysis.id)}
                      className="delete"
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

      <div className="pagination">
        <button
          disabled={pagination.page === 1}
          onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
        >
          이전
        </button>
        <span>
          {pagination.page} /{" "}
          {Math.ceil(pagination.total / pagination.limit) || 1}
        </span>
        <button
          disabled={
            pagination.page >=
            (Math.ceil(pagination.total / pagination.limit) || 1)
          }
          onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
        >
          다음
        </button>
      </div>

      {selectedAnalysis && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>📊 {selectedAnalysis.food_name} 분석 상세</h2>
              <button className="close-btn" onClick={closeModal}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="row">
                <label>사용자:</label>
                <span>{selectedAnalysis.users?.nickname || "익명"}</span>
              </div>
              <div className="row">
                <label>점수:</label>
                <span
                  className={`score-badge ${getScoreColor(
                    selectedAnalysis.score
                  )}`}
                >
                  {selectedAnalysis.score}점
                </span>
              </div>
              <div className="row">
                <label>질병:</label>
                <span>{selectedAnalysis.diseases?.join(", ") || "없음"}</span>
              </div>
              <div className="row">
                <label>약물:</label>
                <span>{selectedAnalysis.medicines?.join(", ") || "없음"}</span>
              </div>
              <div className="row">
                <label>연령대:</label>
                <span>{selectedAnalysis.age_group}</span>
              </div>
              <div className="row">
                <label>성별:</label>
                <span>
                  {selectedAnalysis.gender === "male" ? "남성" : "여성"}
                </span>
              </div>
              <div className="row">
                <label>출처:</label>
                <span>
                  {selectedAnalysis.is_from_food_rules ? "룰베이스" : "AI 분석"}
                </span>
              </div>

              <div className="section" style={{ marginTop: "20px" }}>
                <h4
                  style={{
                    marginBottom: "10px",
                    color: "rgba(255,255,255,0.7)",
                  }}
                >
                  AI 분석 결과 데이터
                </h4>
                <pre
                  className="json-viewer"
                  style={{
                    background: "rgba(0,0,0,0.3)",
                    padding: "12px",
                    borderRadius: "8px",
                    fontSize: "0.8rem",
                    maxHeight: "300px",
                    overflowY: "auto",
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {JSON.stringify(selectedAnalysis.detailed_analysis, null, 2)}
                </pre>
              </div>

              <div className="row" style={{ marginTop: "15px" }}>
                <label>분석일:</label>
                <span>
                  {new Date(selectedAnalysis.created_at).toLocaleString(
                    "ko-KR"
                  )}
                </span>
              </div>
            </div>
            <div className="modal-footer">
              <button
                onClick={() => handleDeleteAnalysis(selectedAnalysis.id)}
                className="delete-btn"
              >
                삭제
              </button>
              <button onClick={closeModal} className="cancel-btn">
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminFoodAnalysis;
