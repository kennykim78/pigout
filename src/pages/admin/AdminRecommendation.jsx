import { useState, useEffect } from "react";
import * as adminApi from "../../services/adminApi";
import "./AdminRecommendation.scss";

function AdminRecommendation() {
  const [activeTab, setActiveTab] = useState("daily");
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  // 일일 추천 기록
  const [recommendations, setRecommendations] = useState([]);
  const [recPagination, setRecPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
  });

  // 글로벌 캐시
  const [caches, setCaches] = useState([]);
  const [cacheStats, setCacheStats] = useState({
    total: 0,
    totalHits: 0,
    expired: 0,
  });

  // 밸런스 게임
  const [games, setGames] = useState([]);

  // 모달
  const [selectedItem, setSelectedItem] = useState(null);
  const [modalMode, setModalMode] = useState(null);
  const [newGameForm, setNewGameForm] = useState({
    week_key: "",
    question: "",
    option_a_label: "",
    option_a_emoji: "",
    option_b_label: "",
    option_b_emoji: "",
    expires_at: "",
  });

  useEffect(() => {
    loadData();
  }, [activeTab, recPagination.page]);

  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");

  const loadData = async () => {
    setLoading(true);
    try {
      if (activeTab === "daily") {
        const data = await adminApi.getRecommendations(
          recPagination.page,
          recPagination.limit,
          searchTerm
        );
        setRecommendations(data.recommendations || []);
        setRecPagination((prev) => ({ ...prev, total: data.total || 0 }));
      } else if (activeTab === "cache") {
        const data = await adminApi.getRecommendationCache(searchTerm);
        setCaches(data.caches || []);
        setCacheStats(data.stats || { total: 0, totalHits: 0, expired: 0 });
      } else if (activeTab === "balance") {
        const data = await adminApi.getBalanceGames();
        setGames(data.games || []);
      }
      setLoading(false);
    } catch (error) {
      console.error("데이터 로드 실패:", error);
      setLoading(false);
    }
  };

  const sortedRecommendations = [...recommendations].sort((a, b) => {
    let aVal, bVal;
    switch (sortBy) {
      case "created_at":
        aVal = new Date(a.created_at).getTime();
        bVal = new Date(b.created_at).getTime();
        break;
      case "nickname":
        aVal = a.users?.nickname || "";
        bVal = b.users?.nickname || "";
        return sortOrder === "asc"
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      case "food_name":
        aVal = a.food_content?.name || "";
        bVal = b.food_content?.name || "";
        return sortOrder === "asc"
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      default:
        aVal = new Date(a.created_at).getTime();
        bVal = new Date(b.created_at).getTime();
    }
    return sortOrder === "asc" ? aVal - bVal : bVal - aVal;
  });

  const sortedCaches = [...caches].sort((a, b) => {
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
      case "cache_key":
        aVal = a.cache_key || "";
        bVal = b.cache_key || "";
        return sortOrder === "asc"
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      default:
        aVal = new Date(a.created_at).getTime();
        bVal = new Date(b.created_at).getTime();
    }
    return sortOrder === "asc" ? aVal - bVal : bVal - aVal;
  });

  const handleSearch = (e) => {
    e.preventDefault();
    setRecPagination((prev) => ({ ...prev, page: 1 }));
    loadData();
  };

  const handleCreateGame = async () => {
    try {
      await adminApi.createBalanceGame(newGameForm);
      alert("밸런스 게임 생성 완료");
      loadData();
      closeModal();
    } catch (error) {
      console.error("생성 실패:", error);
      alert("생성 실패: " + error.message);
    }
  };

  const openCreateGameModal = () => {
    const nextMonday = new Date();
    nextMonday.setDate(
      nextMonday.getDate() + ((1 + 7 - nextMonday.getDay()) % 7 || 7)
    );
    const weekStr = nextMonday
      .toISOString()
      .split("T")[0]
      .replace(/-/g, "")
      .substring(2, 8);

    const expiry = new Date(nextMonday);
    expiry.setDate(expiry.getDate() + 7);

    setNewGameForm({
      week_key: weekStr,
      question: "",
      option_a_label: "",
      option_a_emoji: "🍱",
      option_b_label: "",
      option_b_emoji: "🥘",
      expires_at: expiry.toISOString().split("T")[0],
    });
    setModalMode("createGame");
  };

  const handleDeleteRecommendation = async (id) => {
    if (!confirm("이 추천 기록을 삭제하시겠습니까?")) return;
    try {
      await adminApi.deleteRecommendation(id);
      alert("삭제 완료");
      loadData();
    } catch (error) {
      console.error("삭제 실패:", error);
    }
  };

  const handleDeleteCache = async (id) => {
    if (!confirm("이 캐시를 삭제하시겠습니까?")) return;
    try {
      await adminApi.deleteRecommendationCache(id);
      alert("삭제 완료");
      loadData();
    } catch (error) {
      console.error("삭제 실패:", error);
    }
  };

  const handleClearExpiredCache = async () => {
    if (!confirm("만료된 모든 캐시를 삭제하시겠습니까?")) return;
    try {
      await adminApi.clearExpiredRecommendationCache();
      alert("만료 캐시 삭제 완료");
      loadData();
    } catch (error) {
      console.error("삭제 실패:", error);
    }
  };

  const handleDeleteGame = async (id) => {
    if (
      !confirm(
        "이 밸런스 게임을 삭제하시겠습니까?\n관련 투표도 모두 삭제됩니다."
      )
    )
      return;
    try {
      await adminApi.deleteBalanceGame(id);
      alert("삭제 완료");
      loadData();
    } catch (error) {
      console.error("삭제 실패:", error);
    }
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

  const closeModal = () => {
    setModalMode(null);
    setSelectedItem(null);
  };

  return (
    <div className="admin-recommendation">
      <div className="page-header">
        <h1>🎯 내 추천 관리</h1>
        <p>일일 추천, 글로벌 캐시, 밸런스 게임 관리</p>
      </div>

      {/* 탭 네비게이션 */}
      <div className="tab-nav">
        <button
          className={activeTab === "daily" ? "active" : ""}
          onClick={() => setActiveTab("daily")}
        >
          📅 일일 추천 기록
        </button>
        <button
          className={activeTab === "cache" ? "active" : ""}
          onClick={() => setActiveTab("cache")}
        >
          💾 글로벌 캐시
        </button>
        <button
          className={activeTab === "balance" ? "active" : ""}
          onClick={() => setActiveTab("balance")}
        >
          ⚖️ 밸런스 게임
        </button>
      </div>

      {/* 검색 (일일 추천, 캐시에서만) */}
      {(activeTab === "daily" || activeTab === "cache") && (
        <div className="search-section">
          <form onSubmit={handleSearch} className="search-form">
            <input
              type="text"
              placeholder={
                activeTab === "daily"
                  ? "사용자 닉네임, 음식명 검색..."
                  : "캐시 키, 음식명 검색..."
              }
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <button type="submit">검색</button>
          </form>
          <div className="sort-controls">
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              {activeTab === "daily" ? (
                <>
                  <option value="created_at">추천일</option>
                  <option value="nickname">사용자</option>
                  <option value="food_name">추천 음식</option>
                </>
              ) : (
                <>
                  <option value="hit_count">히트수</option>
                  <option value="created_at">생성일</option>
                  <option value="cache_key">캐시 키</option>
                </>
              )}
            </select>
            <button
              className="sort-order-btn"
              onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
            >
              {sortOrder === "asc" ? "↑" : "↓"}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="loading">로딩 중...</div>
      ) : (
        <>
          {/* 일일 추천 기록 탭 */}
          {activeTab === "daily" && (
            <div className="tab-content">
              <div className="content-header">
                <span>총 {recPagination.total}건</span>
              </div>
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>사용자</th>
                      <th>날짜</th>
                      <th>추천 음식</th>
                      <th>민간요법</th>
                      <th>운동</th>
                      <th>액션</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedRecommendations.map((rec) => (
                      <tr key={rec.id}>
                        <td className="user">
                          {rec.users?.nickname || rec.users?.email || "-"}
                        </td>
                        <td className="date">{rec.date}</td>
                        <td className="food">
                          {rec.food_content?.name || "-"}
                        </td>
                        <td className="remedy">
                          {rec.remedy_content?.country}{" "}
                          {rec.remedy_content?.title || "-"}
                        </td>
                        <td className="exercise">
                          {rec.exercise_content?.name || "-"}
                        </td>
                        <td className="actions">
                          <button
                            onClick={() => {
                              setSelectedItem(rec);
                              setModalMode("view");
                            }}
                            className="view"
                          >
                            상세
                          </button>
                          <button
                            onClick={() => handleDeleteRecommendation(rec.id)}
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

              {/* 페이지네이션 */}
              <div className="pagination">
                <button
                  disabled={recPagination.page === 1}
                  onClick={() =>
                    setRecPagination((prev) => ({
                      ...prev,
                      page: prev.page - 1,
                    }))
                  }
                >
                  이전
                </button>
                <span>
                  {recPagination.page} /{" "}
                  {Math.ceil(recPagination.total / recPagination.limit) || 1}
                </span>
                <button
                  disabled={
                    recPagination.page >=
                    Math.ceil(recPagination.total / recPagination.limit)
                  }
                  onClick={() =>
                    setRecPagination((prev) => ({
                      ...prev,
                      page: prev.page + 1,
                    }))
                  }
                >
                  다음
                </button>
              </div>
            </div>
          )}

          {/* 글로벌 캐시 탭 */}
          {activeTab === "cache" && (
            <div className="tab-content">
              <div className="stats-bar">
                <div className="stat-item">
                  <span className="label">전체 캐시</span>
                  <span className="value">{cacheStats.total}개</span>
                </div>
                <div className="stat-item">
                  <span className="label">총 히트</span>
                  <span className="value">
                    {cacheStats.totalHits.toLocaleString()}
                  </span>
                </div>
                <div className="stat-item warning">
                  <span className="label">만료됨</span>
                  <span className="value">{cacheStats.expired}개</span>
                </div>
                <button
                  className="clear-expired"
                  onClick={handleClearExpiredCache}
                >
                  🗑️ 만료 캐시 정리
                </button>
              </div>

              <div className="cache-grid">
                {sortedCaches.map((cache) => (
                  <div key={cache.id} className="cache-card">
                    <div className="card-header">
                      <span className="cache-key">{cache.cache_key}</span>
                      <span className="hit-count">
                        🔥 {cache.hit_count || 0}
                      </span>
                    </div>
                    <div className="card-body">
                      <div className="info-row">
                        <label>나이대:</label>
                        <span>{cache.age_group || "-"}</span>
                      </div>
                      <div className="info-row">
                        <label>성별:</label>
                        <span>{cache.gender || "-"}</span>
                      </div>
                      <div className="info-row">
                        <label>질병:</label>
                        <span>{cache.diseases?.join(", ") || "없음"}</span>
                      </div>
                      <div className="info-row">
                        <label>음식:</label>
                        <span>{cache.food_content?.name || "-"}</span>
                      </div>
                      <div className="info-row">
                        <label>만료:</label>
                        <span
                          className={
                            new Date(cache.expires_at) < new Date()
                              ? "expired"
                              : ""
                          }
                        >
                          {formatDate(cache.expires_at)}
                        </span>
                      </div>
                    </div>
                    <div className="card-actions">
                      <button
                        onClick={() => handleDeleteCache(cache.id)}
                        className="delete"
                      >
                        삭제
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 밸런스 게임 탭 */}
          {activeTab === "balance" && (
            <div className="tab-content">
              <div className="content-header">
                <span>총 {games.length}개 게임</span>
                <button className="create-btn" onClick={openCreateGameModal}>
                  + 새 게임 등록
                </button>
              </div>

              <div className="games-list">
                {games.map((game) => (
                  <div key={game.id} className="game-card">
                    <div className="game-header">
                      <span className="week-key">📅 {game.week_key}</span>
                      <span className="total-votes">
                        총 {game.option_a_votes + game.option_b_votes}표
                      </span>
                    </div>
                    <div className="game-question">
                      <h3>{game.question}</h3>
                    </div>
                    <div className="game-options">
                      <div className="option option-a">
                        <span className="emoji">{game.option_a_emoji}</span>
                        <span className="label">{game.option_a_label}</span>
                        <span className="votes">{game.option_a_votes}표</span>
                      </div>
                      <span className="vs">VS</span>
                      <div className="option option-b">
                        <span className="emoji">{game.option_b_emoji}</span>
                        <span className="label">{game.option_b_label}</span>
                        <span className="votes">{game.option_b_votes}표</span>
                      </div>
                    </div>
                    <div className="game-meta">
                      <span>만료: {formatDate(game.expires_at)}</span>
                    </div>
                    <div className="game-actions">
                      <button
                        onClick={() => handleDeleteGame(game.id)}
                        className="delete"
                      >
                        삭제
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* 상세 모달 */}
      {modalMode === "view" && selectedItem && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>추천 상세</h2>
              <button className="close-btn" onClick={closeModal}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="detail-section">
                <h4>🍽️ 오늘의 추천 음식</h4>
                <p>
                  <strong>{selectedItem.food_content?.name}</strong>
                </p>
                <p>{selectedItem.food_content?.summary}</p>
              </div>
              <div className="detail-section">
                <h4>🌿 민간요법</h4>
                <p>
                  <strong>
                    {selectedItem.remedy_content?.flag}{" "}
                    {selectedItem.remedy_content?.country} -{" "}
                    {selectedItem.remedy_content?.title}
                  </strong>
                </p>
                <p>{selectedItem.remedy_content?.summary}</p>
              </div>
              <div className="detail-section">
                <h4>🏃 추천 운동</h4>
                <p>
                  <strong>{selectedItem.exercise_content?.name}</strong> (
                  {selectedItem.exercise_content?.intensity})
                </p>
                <p>{selectedItem.exercise_content?.summary}</p>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={closeModal} className="cancel-btn">
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 밸런스 게임 등록 모달 */}
      {modalMode === "createGame" && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>⚖️ 밸런스 게임 등록</h2>
              <button className="close-btn" onClick={closeModal}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="edit-form">
                <div className="form-row">
                  <div className="form-group">
                    <label>주차 키 (YYMMDD)</label>
                    <input
                      type="text"
                      value={newGameForm.week_key}
                      onChange={(e) =>
                        setNewGameForm({
                          ...newGameForm,
                          week_key: e.target.value,
                        })
                      }
                      placeholder="240520"
                    />
                  </div>
                  <div className="form-group">
                    <label>만료일</label>
                    <input
                      type="date"
                      value={newGameForm.expires_at}
                      onChange={(e) =>
                        setNewGameForm({
                          ...newGameForm,
                          expires_at: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label>질문</label>
                  <input
                    type="text"
                    value={newGameForm.question}
                    onChange={(e) =>
                      setNewGameForm({
                        ...newGameForm,
                        question: e.target.value,
                      })
                    }
                    placeholder="오늘 점심 메뉴는?"
                  />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>옵션 A 레이블</label>
                    <input
                      type="text"
                      value={newGameForm.option_a_label}
                      onChange={(e) =>
                        setNewGameForm({
                          ...newGameForm,
                          option_a_label: e.target.value,
                        })
                      }
                      placeholder="짜장면"
                    />
                  </div>
                  <div className="form-group">
                    <label>옵션 A 이모지</label>
                    <input
                      type="text"
                      value={newGameForm.option_a_emoji}
                      onChange={(e) =>
                        setNewGameForm({
                          ...newGameForm,
                          option_a_emoji: e.target.value,
                        })
                      }
                      placeholder="🍜"
                    />
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>옵션 B 레이블</label>
                    <input
                      type="text"
                      value={newGameForm.option_b_label}
                      onChange={(e) =>
                        setNewGameForm({
                          ...newGameForm,
                          option_b_label: e.target.value,
                        })
                      }
                      placeholder="짬뽕"
                    />
                  </div>
                  <div className="form-group">
                    <label>옵션 B 이모지</label>
                    <input
                      type="text"
                      value={newGameForm.option_b_emoji}
                      onChange={(e) =>
                        setNewGameForm({
                          ...newGameForm,
                          option_b_emoji: e.target.value,
                        })
                      }
                      placeholder="🥘"
                    />
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={handleCreateGame} className="save-btn">
                등록하기
              </button>
              <button onClick={closeModal} className="cancel-btn">
                취소
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminRecommendation;
