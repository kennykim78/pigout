import { useState, useEffect } from "react";
import * as adminApi from "../../services/adminApi";
import "./AdminAnalysisCache.scss";

function AdminAnalysisCache() {
  const [caches, setCaches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [stats, setStats] = useState({ total: 0, totalHits: 0, expired: 0 });
  const [selectedCache, setSelectedCache] = useState(null);
  const [sortBy, setSortBy] = useState("hit_count");
  const [sortOrder, setSortOrder] = useState("desc");

  useEffect(() => {
    loadCaches();
  }, []);

  const loadCaches = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getAnalysisCache(searchTerm);
      const cacheList = data.caches || [];
      setCaches(cacheList);

      // 통계 계산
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

  const handleViewDetail = (cache) => {
    setSelectedCache(cache);
  };

  const handleDeleteCache = async (id) => {
    if (!confirm("이 분석 캐시를 삭제하시겠습니까?")) return;
    try {
      await adminApi.deleteAnalysisCache(id);
      alert("캐시 삭제 완료");
      loadCaches();
      setSelectedCache(null);
    } catch (error) {
      console.error("삭제 실패:", error);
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
        "⚠️ 모든 AI 분석 캐시를 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다."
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

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleString("ko-KR", {
      year: "numeric",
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

  const filteredCaches = caches.filter((cache) => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      cache.food_name.toLowerCase().includes(search) ||
      (cache.diseases &&
        cache.diseases.some((d) => d.toLowerCase().includes(search)))
    );
  });

  // 정렬된 캐시 리스트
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
      case "expires_at":
        aVal = new Date(a.expires_at).getTime();
        bVal = new Date(b.expires_at).getTime();
        break;
      case "food_name":
        aVal = a.food_name || "";
        bVal = b.food_name || "";
        return sortOrder === "asc"
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      default:
        aVal = a.hit_count || 0;
        bVal = b.hit_count || 0;
    }
    return sortOrder === "asc" ? aVal - bVal : bVal - aVal;
  });

  return (
    <div className="admin-analysis-cache">
      <div className="page-header">
        <h1>🤖 AI 분석 캐시</h1>
        <div className="header-actions">
          <button className="clear-btn" onClick={handleClearExpired}>
            만료 캐시 삭제 ({stats.expired})
          </button>
          <button className="danger-btn" onClick={handleClearAll}>
            🗑️ 전체 삭제
          </button>
        </div>
      </div>

      <p className="description">
        Result2 상세 분석에서 사용되는 음식+질병+약물 조합별 AI 분석 결과
        캐시입니다.
      </p>

      <div className="stats-bar">
        <div className="stat">
          <span className="value">{stats.total.toLocaleString()}</span>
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

      <div className="search-section">
        <input
          type="text"
          placeholder="음식명, 질병 검색..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        <div className="sort-controls">
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="hit_count">히트 수</option>
            <option value="score">점수</option>
            <option value="created_at">생성일</option>
            <option value="expires_at">만료일</option>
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
        <div className="cache-list">
          {sortedCaches.map((cache) => (
            <div
              key={cache.id}
              className={`cache-card ${
                isExpired(cache.expires_at) ? "expired" : ""
              }`}
            >
              <div className="card-header">
                <h3>{cache.food_name}</h3>
                <span className={`score-badge ${getScoreColor(cache.score)}`}>
                  {cache.score}점
                </span>
              </div>
              <div className="card-body">
                <div className="tags">
                  {cache.diseases?.map((d, i) => (
                    <span key={i} className="tag disease">
                      {d}
                    </span>
                  ))}
                  {cache.medicines?.map((m, i) => (
                    <span key={i} className="tag medicine">
                      {m}
                    </span>
                  ))}
                  {(!cache.diseases || cache.diseases.length === 0) &&
                    (!cache.medicines || cache.medicines.length === 0) && (
                      <span className="tag none">일반</span>
                    )}
                </div>
                <div className="meta">
                  <span>🔥 {cache.hit_count}회</span>
                  <span>📅 만료: {formatDate(cache.expires_at)}</span>
                </div>
              </div>
              <div className="card-actions">
                <button
                  className="view-btn"
                  onClick={() => handleViewDetail(cache)}
                >
                  상세보기
                </button>
                <button
                  className="delete-btn"
                  onClick={() => handleDeleteCache(cache.id)}
                >
                  삭제
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 상세 모달 */}
      {selectedCache && (
        <div className="modal-overlay" onClick={() => setSelectedCache(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>🤖 AI 분석 결과 상세</h2>
              <button
                className="close-btn"
                onClick={() => setSelectedCache(null)}
              >
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="info-grid">
                <div className="info-item">
                  <label>음식명</label>
                  <span>{selectedCache.food_name}</span>
                </div>
                <div className="info-item">
                  <label>점수</label>
                  <span
                    className={`score ${getScoreColor(selectedCache.score)}`}
                  >
                    {selectedCache.score}점
                  </span>
                </div>
              </div>

              <div className="section">
                <h4>분석 결과 (JSON)</h4>
                <pre className="json-viewer">
                  {JSON.stringify(selectedCache.detailed_analysis, null, 2)}
                </pre>
              </div>

              <div className="meta-info">
                <span>생성: {formatDate(selectedCache.created_at)}</span>
                <span>만료: {formatDate(selectedCache.expires_at)}</span>
              </div>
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

export default AdminAnalysisCache;
