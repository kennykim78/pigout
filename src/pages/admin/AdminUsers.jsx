import { useState, useEffect } from "react";
import * as adminApi from "../../services/adminApi";
import "./AdminUsers.scss";

function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filter, setFilter] = useState({ verified: "all", provider: "all" });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
  });
  const [selectedUser, setSelectedUser] = useState(null);
  const [modalMode, setModalMode] = useState(null); // 'view', 'edit', 'create'
  const [editForm, setEditForm] = useState({});

  const [detailTab, setDetailTab] = useState("info");
  const [userStatus, setUserStatus] = useState(null);
  const [userHistory, setUserHistory] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    loadUsers();
  }, [pagination.page, filter]);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getUsers(
        pagination.page,
        pagination.limit,
        searchTerm
      );
      setUsers(data.users || []);
      setPagination((prev) => ({ ...prev, total: data.total || 0 }));
      setLoading(false);
    } catch (error) {
      console.error("사용자 목록 로드 실패:", error);
      setUsers([]);
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    setPagination((prev) => ({ ...prev, page: 1 }));
    loadUsers();
  };

  const handleViewUser = (user) => {
    setSelectedUser(user);
    setDetailTab("info");
    setUserStatus(null);
    setUserHistory([]);
    setModalMode("view");
  };

  const loadUserStatus = async (userId) => {
    setDetailLoading(true);
    try {
      const data = await adminApi.getUserStatus(userId);
      setUserStatus(data);
    } catch (error) {
      console.error("유저 상태 로드 실패:", error);
    } finally {
      setDetailLoading(false);
    }
  };

  const loadUserHistory = async (userId) => {
    setDetailLoading(true);
    try {
      const data = await adminApi.getUserHistory(userId, 1, 50);
      setUserHistory(data.historyList || []);
    } catch (error) {
      console.error("유저 히스토리 로드 실패:", error);
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (modalMode === "view" && selectedUser) {
      if (detailTab === "status" && !userStatus) {
        loadUserStatus(selectedUser.id);
      } else if (detailTab === "history" && userHistory.length === 0) {
        loadUserHistory(selectedUser.id);
      }
    }
  }, [detailTab, modalMode, selectedUser]);

  const handleEditUser = (user) => {
    setSelectedUser(user);
    setEditForm({
      nickname: user.nickname || "",
      age: user.age || "",
      gender: user.gender || "",
      diseases: user.diseases?.join(", ") || "",
    });
    setModalMode("edit");
  };

  const handleCreateUser = () => {
    setSelectedUser(null);
    setEditForm({
      device_id: "",
      nickname: "",
      email: "",
      age: "",
      gender: "",
      diseases: "",
    });
    setModalMode("create");
  };

  const handleSaveUser = async () => {
    try {
      const userData = {
        ...editForm,
        diseases: editForm.diseases
          ? editForm.diseases.split(",").map((d) => d.trim())
          : [],
        age: editForm.age ? parseInt(editForm.age) : null,
      };

      if (modalMode === "edit" && selectedUser) {
        await adminApi.updateUser(selectedUser.id, userData);
        alert("사용자 수정 완료");
      } else {
        alert("사용자 등록 기능은 아직 지원되지 않습니다.");
      }

      setModalMode(null);
      loadUsers();
    } catch (error) {
      console.error("사용자 저장 실패:", error);
      alert("저장 실패: " + error.message);
    }
  };

  const handleDeleteUser = async (userId) => {
    if (
      !confirm(
        "정말 이 사용자를 삭제하시겠습니까?\n연관된 모든 데이터가 삭제됩니다."
      )
    ) {
      return;
    }

    try {
      await adminApi.deleteUser(userId);
      alert("사용자 삭제 완료");
      loadUsers();
    } catch (error) {
      console.error("사용자 삭제 실패:", error);
      alert("삭제 실패: " + error.message);
    }
  };

  const closeModal = () => {
    setModalMode(null);
    setSelectedUser(null);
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

  const getProviderBadge = (provider) => {
    const badges = {
      kakao: { label: "카카오", color: "yellow" },
      naver: { label: "네이버", color: "green" },
      google: { label: "구글", color: "red" },
      apple: { label: "애플", color: "gray" },
    };
    return badges[provider] || null;
  };

  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");

  // 검색 필터링
  const filteredUsers = users.filter((user) => {
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      if (
        !user.nickname?.toLowerCase().includes(search) &&
        !user.email?.toLowerCase().includes(search) &&
        !user.device_id?.toLowerCase().includes(search)
      ) {
        return false;
      }
    }
    if (filter.verified !== "all") {
      if (filter.verified === "true" && !user.is_verified) return false;
      if (filter.verified === "false" && user.is_verified) return false;
    }
    if (filter.provider !== "all" && user.provider !== filter.provider) {
      return false;
    }
    return true;
  });

  const sortedUsers = [...filteredUsers].sort((a, b) => {
    let aVal, bVal;
    switch (sortBy) {
      case "created_at":
        aVal = new Date(a.created_at).getTime();
        bVal = new Date(b.created_at).getTime();
        break;
      case "last_login":
        aVal = new Date(a.last_login).getTime();
        bVal = new Date(b.last_login).getTime();
        break;
      case "nickname":
        aVal = a.nickname || "";
        bVal = b.nickname || "";
        return sortOrder === "asc"
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      case "age":
        aVal = a.age || 0;
        bVal = b.age || 0;
        break;
      default:
        aVal = new Date(a.created_at).getTime();
        bVal = new Date(b.created_at).getTime();
    }
    return sortOrder === "asc" ? aVal - bVal : bVal - aVal;
  });

  return (
    <div className="admin-users">
      <div className="page-header">
        <div className="header-left">
          <h1>👥 사용자 관리</h1>
          <span className="total-count">총 {pagination.total}명</span>
        </div>
        <button className="create-btn" onClick={handleCreateUser}>
          + 사용자 등록
        </button>
      </div>

      {/* 검색 및 필터 */}
      <div className="search-section">
        <form onSubmit={handleSearch} className="search-form">
          <input
            type="text"
            placeholder="닉네임, 이메일, 기기ID 검색..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <button type="submit">검색</button>
        </form>
        <div className="filters">
          <select
            value={filter.verified}
            onChange={(e) => setFilter({ ...filter, verified: e.target.value })}
          >
            <option value="all">인증 상태: 전체</option>
            <option value="true">인증됨</option>
            <option value="false">미인증</option>
          </select>
          <select
            value={filter.provider}
            onChange={(e) => setFilter({ ...filter, provider: e.target.value })}
          >
            <option value="all">로그인: 전체</option>
            <option value="kakao">카카오</option>
            <option value="naver">네이버</option>
            <option value="google">구글</option>
          </select>
          <div className="sort-controls">
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="created_at">가입일</option>
              <option value="last_login">마지막 로그인</option>
              <option value="nickname">닉네임</option>
              <option value="age">나이</option>
            </select>
            <button
              className="sort-order-btn"
              onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
            >
              {sortOrder === "asc" ? "↑" : "↓"}
            </button>
          </div>
        </div>
      </div>

      {/* 사용자 테이블 */}
      {loading ? (
        <div className="loading">로딩 중...</div>
      ) : (
        <div className="table-wrapper">
          <table className="users-table">
            <thead>
              <tr>
                <th>닉네임</th>
                <th>이메일</th>
                <th>기저질환</th>
                <th>나이/성별</th>
                <th>로그인</th>
                <th>인증</th>
                <th>가입일</th>
                <th>액션</th>
              </tr>
            </thead>
            <tbody>
              {sortedUsers.map((user) => (
                <tr key={user.id}>
                  <td className="nickname">{user.nickname || "-"}</td>
                  <td className="email">{user.email || "-"}</td>
                  <td className="diseases">
                    {user.diseases?.length > 0 ? (
                      <span className="disease-tags">
                        {user.diseases.slice(0, 2).map((d, i) => (
                          <span key={i} className="tag">
                            {d}
                          </span>
                        ))}
                        {user.diseases.length > 2 && (
                          <span className="more">
                            +{user.diseases.length - 2}
                          </span>
                        )}
                      </span>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="age-gender">
                    {user.age || "-"}세 /{" "}
                    {user.gender === "male"
                      ? "남"
                      : user.gender === "female"
                      ? "여"
                      : "-"}
                  </td>
                  <td className="provider">
                    {user.provider ? (
                      <span
                        className={`badge ${
                          getProviderBadge(user.provider)?.color
                        }`}
                      >
                        {getProviderBadge(user.provider)?.label}
                      </span>
                    ) : (
                      <span className="badge guest">게스트</span>
                    )}
                  </td>
                  <td className="verified">
                    {user.is_verified ? (
                      <span className="status verified">✓</span>
                    ) : (
                      <span className="status unverified">✗</span>
                    )}
                  </td>
                  <td className="date">{formatDate(user.created_at)}</td>
                  <td className="actions">
                    <button
                      onClick={() => handleViewUser(user)}
                      className="action-btn view"
                    >
                      상세
                    </button>
                    <button
                      onClick={() => handleEditUser(user)}
                      className="action-btn edit"
                    >
                      수정
                    </button>
                    <button
                      onClick={() => handleDeleteUser(user.id)}
                      className="action-btn delete"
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

      {/* 페이지네이션 */}
      <div className="pagination">
        <button
          disabled={pagination.page === 1}
          onClick={() =>
            setPagination((prev) => ({ ...prev, page: prev.page - 1 }))
          }
        >
          이전
        </button>
        <span>
          {pagination.page} / {Math.ceil(pagination.total / pagination.limit)}
        </span>
        <button
          disabled={
            pagination.page >= Math.ceil(pagination.total / pagination.limit)
          }
          onClick={() =>
            setPagination((prev) => ({ ...prev, page: prev.page + 1 }))
          }
        >
          다음
        </button>
      </div>

      {/* 모달 */}
      {modalMode && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>
                {modalMode === "view" && "사용자 상세"}
                {modalMode === "edit" && "사용자 수정"}
                {modalMode === "create" && "사용자 등록"}
              </h2>
              <button className="close-btn" onClick={closeModal}>
                ×
              </button>
            </div>
            <div className="modal-body">
              {modalMode === "view" && selectedUser && (
                <>
                  <div className="modal-tabs">
                    <button
                      className={detailTab === "info" ? "active" : ""}
                      onClick={() => setDetailTab("info")}
                    >
                      기본 정보
                    </button>
                    <button
                      className={detailTab === "status" ? "active" : ""}
                      onClick={() => setDetailTab("status")}
                    >
                      수명 상태
                    </button>
                    <button
                      className={detailTab === "history" ? "active" : ""}
                      onClick={() => setDetailTab("history")}
                    >
                      활동 내역
                    </button>
                  </div>

                  {detailTab === "info" && (
                    <div className="user-details">
                      <div className="detail-row">
                        <label>ID:</label>
                        <span>{selectedUser.id}</span>
                      </div>
                      <div className="detail-row">
                        <label>기기 ID:</label>
                        <span>{selectedUser.device_id}</span>
                      </div>
                      <div className="detail-row">
                        <label>닉네임:</label>
                        <span>{selectedUser.nickname || "-"}</span>
                      </div>
                      <div className="detail-row">
                        <label>이메일:</label>
                        <span>{selectedUser.email || "-"}</span>
                      </div>
                      <div className="detail-row">
                        <label>전화번호:</label>
                        <span>{selectedUser.phone || "-"}</span>
                      </div>
                      <div className="detail-row">
                        <label>나이:</label>
                        <span>{selectedUser.age || "-"}세</span>
                      </div>
                      <div className="detail-row">
                        <label>성별:</label>
                        <span>
                          {selectedUser.gender === "male"
                            ? "남성"
                            : selectedUser.gender === "female"
                            ? "여성"
                            : "-"}
                        </span>
                      </div>
                      <div className="detail-row">
                        <label>기저질환:</label>
                        <span>{selectedUser.diseases?.join(", ") || "-"}</span>
                      </div>
                      <div className="detail-row">
                        <label>로그인:</label>
                        <span>
                          {getProviderBadge(selectedUser.provider)?.label ||
                            "게스트"}
                        </span>
                      </div>
                      <div className="detail-row">
                        <label>인증 여부:</label>
                        <span>
                          {selectedUser.is_verified ? "인증됨" : "미인증"}
                        </span>
                      </div>
                      <div className="detail-row">
                        <label>가입일:</label>
                        <span>{formatDate(selectedUser.created_at)}</span>
                      </div>
                    </div>
                  )}

                  {detailTab === "status" && (
                    <div className="user-status-view">
                      {detailLoading ? (
                        <div className="inner-loading">불러오는 중...</div>
                      ) : userStatus ? (
                        <div className="status-grid">
                          <div className="status-item">
                            <label>현재 기대수명</label>
                            <span className="value highlighting">
                              {userStatus.currentLifeExpectancy}세
                            </span>
                            <small>
                              (기초: {userStatus.initialLifeExpectancy}세)
                            </small>
                          </div>
                          <div className="status-item">
                            <label>총 수명 변화</label>
                            <span
                              className={`value ${
                                userStatus.totalLifeChangeDays >= 0
                                  ? "plus"
                                  : "minus"
                              }`}
                            >
                              {userStatus.totalLifeChangeDays > 0 ? "+" : ""}
                              {userStatus.totalLifeChangeDays}일
                            </span>
                          </div>
                          <div className="status-item">
                            <label>오늘의 변화</label>
                            <span
                              className={`value ${
                                userStatus.todayLifeChangeDays >= 0
                                  ? "plus"
                                  : "minus"
                              }`}
                            >
                              {userStatus.todayLifeChangeDays > 0 ? "+" : ""}
                              {userStatus.todayLifeChangeDays}일
                            </span>
                          </div>
                          <div className="status-message">
                            <p>{userStatus.wittyMessage}</p>
                          </div>
                        </div>
                      ) : (
                        <div className="no-data">상태 데이터가 없습니다.</div>
                      )}
                    </div>
                  )}

                  {detailTab === "history" && (
                    <div className="user-history-view">
                      {detailLoading ? (
                        <div className="inner-loading">불러오는 중...</div>
                      ) : userHistory && userHistory.length > 0 ? (
                        <div className="history-timeline">
                          {userHistory.map((day) => (
                            <div key={day.date} className="history-day">
                              <div className="day-header">
                                <h4>{day.date}</h4>
                                <span
                                  className={`day-total ${
                                    day.dailyTotal >= 0 ? "plus" : "minus"
                                  }`}
                                >
                                  {day.dailyTotal > 0 ? "+" : ""}
                                  {day.dailyTotal}일
                                </span>
                              </div>
                              <div className="day-items">
                                {day.items.map((item) => (
                                  <div key={item.id} className="history-item">
                                    <span className="time">{item.time}</span>
                                    <span className="name">{item.name}</span>
                                    <span
                                      className={`change ${
                                        item.lifeChangeDays >= 0
                                          ? "plus"
                                          : "minus"
                                      }`}
                                    >
                                      {item.lifeChangeDays > 0 ? "+" : ""}
                                      {item.lifeChangeDays}일
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="no-data">활동 내역이 없습니다.</div>
                      )}
                    </div>
                  )}
                </>
              )}

              {(modalMode === "edit" || modalMode === "create") && (
                <div className="edit-form">
                  {modalMode === "create" && (
                    <div className="form-group">
                      <label>기기 ID *</label>
                      <input
                        type="text"
                        value={editForm.device_id || ""}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            device_id: e.target.value,
                          })
                        }
                        placeholder="device_xxxxxxxx"
                      />
                    </div>
                  )}
                  <div className="form-group">
                    <label>닉네임</label>
                    <input
                      type="text"
                      value={editForm.nickname || ""}
                      onChange={(e) =>
                        setEditForm({ ...editForm, nickname: e.target.value })
                      }
                      placeholder="닉네임 입력"
                    />
                  </div>
                  {modalMode === "create" && (
                    <div className="form-group">
                      <label>이메일</label>
                      <input
                        type="email"
                        value={editForm.email || ""}
                        onChange={(e) =>
                          setEditForm({ ...editForm, email: e.target.value })
                        }
                        placeholder="example@email.com"
                      />
                    </div>
                  )}
                  <div className="form-row">
                    <div className="form-group">
                      <label>나이</label>
                      <input
                        type="number"
                        value={editForm.age || ""}
                        onChange={(e) =>
                          setEditForm({ ...editForm, age: e.target.value })
                        }
                        placeholder="30"
                      />
                    </div>
                    <div className="form-group">
                      <label>성별</label>
                      <select
                        value={editForm.gender || ""}
                        onChange={(e) =>
                          setEditForm({ ...editForm, gender: e.target.value })
                        }
                      >
                        <option value="">선택</option>
                        <option value="male">남성</option>
                        <option value="female">여성</option>
                      </select>
                    </div>
                  </div>
                  <div className="form-group">
                    <label>기저질환 (쉼표로 구분)</label>
                    <input
                      type="text"
                      value={editForm.diseases || ""}
                      onChange={(e) =>
                        setEditForm({ ...editForm, diseases: e.target.value })
                      }
                      placeholder="당뇨, 고혈압, 고지혈증"
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer">
              {modalMode === "view" && (
                <button
                  onClick={() => handleEditUser(selectedUser)}
                  className="edit-btn"
                >
                  수정하기
                </button>
              )}
              {(modalMode === "edit" || modalMode === "create") && (
                <button onClick={handleSaveUser} className="save-btn">
                  저장
                </button>
              )}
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

export default AdminUsers;
