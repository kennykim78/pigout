import { useState, useEffect } from "react";
import * as adminApi from "../../services/adminApi";
import "./AdminComments.scss";

function AdminComments() {
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 30,
    total: 0,
  });

  useEffect(() => {
    loadComments();
  }, [pagination.page]);

  const loadComments = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getComments(
        pagination.page,
        pagination.limit
      );
      setComments(data.comments || []);
      setPagination((prev) => ({ ...prev, total: data.total || 0 }));
      setLoading(false);
    } catch (error) {
      console.error("댓글 목록 로드 실패:", error);
      setComments([]);
      setLoading(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!confirm("이 댓글을 삭제하시겠습니까?")) return;
    try {
      await adminApi.deleteComment(commentId);
      alert("댓글 삭제 완료");
      loadComments();
    } catch (error) {
      console.error("댓글 삭제 실패:", error);
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString("ko-KR", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const filteredComments = comments.filter((c) => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    const nickname = c.users?.nickname || "";
    return (
      nickname.toLowerCase().includes(search) ||
      c.content?.toLowerCase().includes(search) ||
      c.posts?.food_name?.toLowerCase().includes(search)
    );
  });

  const sortedComments = [...filteredComments].sort((a, b) => {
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
        aVal = a.posts?.food_name || "";
        bVal = b.posts?.food_name || "";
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
    <div className="admin-comments">
      <div className="page-header">
        <h1>💬 댓글 관리</h1>
        <span className="total-count">총 {pagination.total}개</span>
      </div>

      <div className="search-section">
        <input
          type="text"
          placeholder="작성자, 내용, 게시글 검색..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        <div className="sort-controls">
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="created_at">작성일</option>
            <option value="nickname">작성자</option>
            <option value="food_name">게시글(음식)</option>
          </select>
          <button
            className="sort-order-btn"
            onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
          >
            {sortOrder === "asc" ? "↑" : "↓"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="loading">로딩 중...</div>
      ) : (
        <div className="comments-list">
          {sortedComments.map((comment) => (
            <div key={comment.id} className="comment-item">
              <div className="comment-header">
                <span className="nickname">
                  {comment.users?.nickname || "익명"}
                </span>
                <span className="post-food">
                  📝 {comment.posts?.food_name || "삭제된 게시글"}
                </span>
                <span className="date">{formatDate(comment.created_at)}</span>
              </div>
              <p className="content">{comment.content}</p>
              <div className="actions">
                <button
                  onClick={() => handleDeleteComment(comment.id)}
                  className="delete-btn"
                >
                  삭제
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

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
    </div>
  );
}

export default AdminComments;
