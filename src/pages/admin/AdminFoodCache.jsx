import { useState, useEffect } from "react";
import * as adminApi from "../../services/adminApi";
import "./AdminFoodCache.scss";

function AdminFoodCache() {
  const [caches, setCaches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCache, setSelectedCache] = useState(null);
  const [modalMode, setModalMode] = useState(null);
  const [sortBy, setSortBy] = useState("updated_at");
  const [sortOrder, setSortOrder] = useState("desc");

  useEffect(() => {
    loadCaches();
  }, []);

  const loadCaches = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getFoodCache(searchTerm);
      setCaches(data.caches || []);
      setLoading(false);
    } catch (error) {
      console.error("캐시 로드 실패:", error);
      setCaches([]);
      setLoading(false);
    }
  };

  const handleViewCache = (cache) => {
    setSelectedCache(cache);
    setModalMode("view");
  };

  const handleDeleteCache = async (cacheId) => {
    if (!confirm("이 캐시를 삭제하시겠습니까?\n다음 분석 시 새로 생성됩니다."))
      return;
    try {
      await adminApi.deleteFoodCache(cacheId);
      alert("캐시 삭제 완료");
      loadCaches();
    } catch (error) {
      console.error("삭제 실패:", error);
    }
  };

  const handleClearAllCache = async () => {
    if (
      !confirm(
        "모든 음식 캐시를 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다."
      )
    )
      return;
    try {
      await adminApi.clearAllFoodCache();
      alert("전체 캐시 삭제 완료");
      loadCaches();
    } catch (error) {
      console.error("전체 삭제 실패:", error);
    }
  };

  const closeModal = () => {
    setModalMode(null);
    setSelectedCache(null);
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString("ko-KR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const filteredCaches = caches.filter((cache) => {
    if (!searchTerm) return true;
    return cache.food_name.toLowerCase().includes(searchTerm.toLowerCase());
  });

  // 정렬된 캐시 리스트
  const sortedCaches = [...filteredCaches].sort((a, b) => {
    let aVal, bVal;
    switch (sortBy) {
      case "food_name":
        aVal = a.food_name || "";
        bVal = b.food_name || "";
        return sortOrder === "asc"
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      case "created_at":
        aVal = new Date(a.created_at).getTime();
        bVal = new Date(b.created_at).getTime();
        break;
      case "updated_at":
        aVal = new Date(a.updated_at).getTime();
        bVal = new Date(b.updated_at).getTime();
        break;
      default:
        aVal = new Date(a.updated_at).getTime();
        bVal = new Date(b.updated_at).getTime();
    }
    return sortOrder === "asc" ? aVal - bVal : bVal - aVal;
  });

  return (
    <div className="admin-food-cache">
      <div className="page-header">
        <div className="header-left">
          <h1>🍔 음식 캐시</h1>
          <span className="total-count">{caches.length}개</span>
        </div>
        <button className="danger-btn" onClick={handleClearAllCache}>
          전체 삭제
        </button>
      </div>

      <p className="description">
        Result01 기본 분석에서 사용되는 음식별 영양정보, 일반 분석, 조리법
        캐시입니다.
      </p>

      <div className="search-section">
        <input
          type="text"
          placeholder="음식명 검색..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        <div className="sort-controls">
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="updated_at">수정일</option>
            <option value="created_at">생성일</option>
            <option value="food_name">음식명</option>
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
          <table className="cache-table">
            <thead>
              <tr>
                <th>음식명</th>
                <th>영양정보</th>
                <th>생성일</th>
                <th>수정일</th>
                <th>액션</th>
              </tr>
            </thead>
            <tbody>
              {sortedCaches.map((cache) => (
                <tr key={cache.id}>
                  <td className="food-name">{cache.food_name}</td>
                  <td className="nutrition-preview">
                    {cache.nutrition_json?.calories || "-"}
                  </td>
                  <td className="date">{formatDate(cache.created_at)}</td>
                  <td className="date">{formatDate(cache.updated_at)}</td>
                  <td className="actions">
                    <button
                      onClick={() => handleViewCache(cache)}
                      className="view-btn"
                    >
                      상세
                    </button>
                    <button
                      onClick={() => handleDeleteCache(cache.id)}
                      className="delete-btn"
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
      {modalMode === "view" && selectedCache && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>🍔 {selectedCache.food_name}</h2>
              <button className="close-btn" onClick={closeModal}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="section">
                <h4>영양 정보</h4>
                <pre className="json-viewer">
                  {JSON.stringify(selectedCache.nutrition_json, null, 2)}
                </pre>
              </div>
              <div className="section">
                <h4>일반 분석</h4>
                <pre className="json-viewer">
                  {JSON.stringify(selectedCache.general_analysis_json, null, 2)}
                </pre>
              </div>
              <div className="section">
                <h4>조리법</h4>
                <pre className="json-viewer">
                  {JSON.stringify(selectedCache.cooking_tips_json, null, 2)}
                </pre>
              </div>
              <div className="meta-info">
                <span>생성: {formatDate(selectedCache.created_at)}</span>
                <span>수정: {formatDate(selectedCache.updated_at)}</span>
              </div>
            </div>
            <div className="modal-footer">
              <button
                onClick={() => handleDeleteCache(selectedCache.id)}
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

export default AdminFoodCache;
