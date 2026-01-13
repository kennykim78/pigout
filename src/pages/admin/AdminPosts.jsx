import { useState, useEffect } from "react";
import * as adminApi from "../../services/adminApi";
import "./AdminPosts.scss";

function AdminPosts() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filter, setFilter] = useState({ isPublic: "all", hasReports: "all" });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
  });
  const [selectedPost, setSelectedPost] = useState(null);
  const [modalMode, setModalMode] = useState(null);

  // 댓글 관련 state
  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);

  // 수정 관련 state
  const [editingPost, setEditingPost] = useState(null);
  const [editingComment, setEditingComment] = useState(null);
  const [editForm, setEditForm] = useState({ comment: "", food_name: "" });
  const [editCommentContent, setEditCommentContent] = useState("");

  useEffect(() => {
    loadPosts();
  }, [pagination.page, filter]);

  const loadPosts = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getPosts(
        pagination.page,
        pagination.limit,
        searchTerm
      );
      setPosts(data.posts || []);
      setPagination((prev) => ({ ...prev, total: data.total || 0 }));
      setLoading(false);
    } catch (error) {
      console.error("게시글 목록 로드 실패:", error);
      setPosts([]);
      setLoading(false);
    }
  };

  // 게시글별 댓글 로드
  const loadComments = async (postId) => {
    setCommentsLoading(true);
    try {
      const data = await adminApi.getCommentsByPostId(postId);
      setComments(data.comments || []);
      setCommentsLoading(false);
    } catch (error) {
      console.error("댓글 로드 실패:", error);
      setComments([]);
      setCommentsLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    setPagination((prev) => ({ ...prev, page: 1 }));
    loadPosts();
  };

  const handleViewPost = async (post) => {
    setSelectedPost(post);
    setModalMode("view");
    // 댓글도 함께 로드
    await loadComments(post.id);
  };

  const handleToggleVisibility = async (post) => {
    if (
      !confirm(
        `이 게시글을 ${post.is_public ? "숨김" : "공개"} 처리하시겠습니까?`
      )
    )
      return;

    try {
      await adminApi.updatePostVisibility(post.id, !post.is_public);
      alert(`게시글 ${post.is_public ? "숨김" : "공개"} 처리 완료`);
      loadPosts();
      closeModal();
    } catch (error) {
      console.error("게시글 상태 변경 실패:", error);
    }
  };

  const handleDeletePost = async (postId) => {
    if (
      !confirm(
        "정말 이 게시글을 삭제하시겠습니까?\n연관된 댓글과 좋아요도 모두 삭제됩니다."
      )
    )
      return;

    try {
      await adminApi.deletePost(postId);
      alert("게시글 삭제 완료");
      loadPosts();
      closeModal();
    } catch (error) {
      console.error("게시글 삭제 실패:", error);
    }
  };

  // 댓글 삭제
  const handleDeleteComment = async (commentId) => {
    if (!confirm("이 댓글을 삭제하시겠습니까?")) return;

    try {
      await adminApi.deleteComment(commentId);
      alert("댓글 삭제 완료");
      // 댓글 목록 새로고침
      if (selectedPost) {
        await loadComments(selectedPost.id);
      }
    } catch (error) {
      console.error("댓글 삭제 실패:", error);
    }
  };

  // 게시글 수정 시작
  const handleEditPost = (post) => {
    setEditingPost(post);
    setEditForm({
      comment: post.comment || "",
      food_name: post.food_name || "",
    });
    setModalMode("editPost");
  };

  // 게시글 수정 저장
  const handleSavePost = async () => {
    if (!editingPost) return;
    try {
      await adminApi.updatePost(editingPost.id, editForm);
      alert("게시글 수정 완료");
      loadPosts();
      closeModal();
    } catch (error) {
      console.error("게시글 수정 실패:", error);
    }
  };

  // 댓글 수정 시작
  const handleEditComment = (comment) => {
    setEditingComment(comment);
    setEditCommentContent(comment.content || "");
    setModalMode("editComment");
  };

  // 댓글 수정 저장
  const handleSaveComment = async () => {
    if (!editingComment) return;
    try {
      await adminApi.updateComment(editingComment.id, editCommentContent);
      alert("댓글 수정 완료");
      if (selectedPost) {
        await loadComments(selectedPost.id);
      }
      setModalMode("view");
      setEditingComment(null);
    } catch (error) {
      console.error("댓글 수정 실패:", error);
    }
  };

  const closeModal = () => {
    setModalMode(null);
    setSelectedPost(null);
    setComments([]);
    setEditingPost(null);
    setEditingComment(null);
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString("ko-KR", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getScoreColor = (score) => {
    if (score >= 80) return "green";
    if (score >= 60) return "yellow";
    if (score >= 40) return "orange";
    return "red";
  };

  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");

  const filteredPosts = posts.filter((post) => {
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      const nickname = post.users?.nickname || "";
      if (
        !post.food_name?.toLowerCase().includes(search) &&
        !nickname.toLowerCase().includes(search) &&
        !post.comment?.toLowerCase().includes(search)
      ) {
        return false;
      }
    }
    if (filter.isPublic !== "all") {
      if (filter.isPublic === "true" && !post.is_public) return false;
      if (filter.isPublic === "false" && post.is_public) return false;
    }
    if (filter.hasReports === "true" && (post.report_count || 0) === 0)
      return false;
    return true;
  });

  const sortedPosts = [...filteredPosts].sort((a, b) => {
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
      case "like_count":
        aVal = a.like_count || 0;
        bVal = b.like_count || 0;
        break;
      case "comment_count":
        aVal = a.comment_count || 0;
        bVal = b.comment_count || 0;
        break;
      case "report_count":
        aVal = a.report_count || 0;
        bVal = b.report_count || 0;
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
    <div className="admin-posts">
      <div className="page-header">
        <h1>📝 게시글 &amp; 댓글 관리</h1>
        <span className="total-count">총 {pagination.total}개</span>
      </div>

      {/* 검색 및 필터 */}
      <div className="search-section">
        <form onSubmit={handleSearch} className="search-form">
          <input
            type="text"
            placeholder="음식명, 작성자, 내용 검색..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <button type="submit">검색</button>
        </form>
        <div className="filters">
          <select
            value={filter.isPublic}
            onChange={(e) => setFilter({ ...filter, isPublic: e.target.value })}
          >
            <option value="all">공개 상태: 전체</option>
            <option value="true">공개</option>
            <option value="false">숨김</option>
          </select>
          <select
            value={filter.hasReports}
            onChange={(e) =>
              setFilter({ ...filter, hasReports: e.target.value })
            }
          >
            <option value="all">신고: 전체</option>
            <option value="true">신고 있음</option>
          </select>
          <div className="sort-controls">
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="created_at">작성일</option>
              <option value="score">점수</option>
              <option value="like_count">좋아요</option>
              <option value="comment_count">댓글</option>
              <option value="report_count">신고수</option>
              <option value="food_name">음식명</option>
              <option value="nickname">작성자</option>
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

      {/* 게시글 테이블 */}
      {loading ? (
        <div className="loading">로딩 중...</div>
      ) : (
        <div className="table-wrapper">
          <table className="posts-table">
            <thead>
              <tr>
                <th>작성자</th>
                <th>음식</th>
                <th>점수</th>
                <th>내용</th>
                <th>반응</th>
                <th>신고</th>
                <th>공개</th>
                <th>작성일</th>
                <th>액션</th>
              </tr>
            </thead>
            <tbody>
              {sortedPosts.map((post) => (
                <tr
                  key={post.id}
                  className={!post.is_public ? "hidden-post" : ""}
                >
                  <td className="nickname">{post.users?.nickname || "익명"}</td>
                  <td className="food-name">{post.food_name}</td>
                  <td className="score">
                    <span
                      className={`score-badge ${getScoreColor(post.score)}`}
                    >
                      {post.score}점
                    </span>
                  </td>
                  <td className="comment">
                    {post.comment?.length > 30
                      ? post.comment.substring(0, 30) + "..."
                      : post.comment}
                  </td>
                  <td className="reactions">
                    <span>❤️ {post.like_count}</span>
                    <span>💬 {post.comment_count}</span>
                  </td>
                  <td className="report-count">
                    {post.report_count > 0 ? (
                      <span className="has-reports">
                        🚨 {post.report_count}
                      </span>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="visibility">
                    {post.is_public ? (
                      <span className="public">공개</span>
                    ) : (
                      <span className="hidden">숨김</span>
                    )}
                  </td>
                  <td className="date">{formatDate(post.created_at)}</td>
                  <td className="actions">
                    <button
                      onClick={() => handleViewPost(post)}
                      className="action-btn view"
                    >
                      상세
                    </button>
                    <button
                      onClick={() => handleToggleVisibility(post)}
                      className={`action-btn ${
                        post.is_public ? "hide" : "show"
                      }`}
                    >
                      {post.is_public ? "숨김" : "공개"}
                    </button>
                    <button
                      onClick={() => handleDeletePost(post.id)}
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

      {/* 상세 모달 (댓글 통합) */}
      {modalMode === "view" && selectedPost && (
        <div className="modal-overlay" onClick={closeModal}>
          <div
            className="modal-content large"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>📝 게시글 상세 &amp; 댓글 관리</h2>
              <button className="close-btn" onClick={closeModal}>
                ×
              </button>
            </div>
            <div className="modal-body">
              {/* 게시글 정보 */}
              <div className="post-detail">
                <div className="detail-section-header">
                  <h3>📄 게시글 정보</h3>
                </div>
                <div className="detail-grid">
                  <div className="detail-row">
                    <label>작성자:</label>
                    <span>{selectedPost.nickname}</span>
                  </div>
                  <div className="detail-row">
                    <label>음식:</label>
                    <span>{selectedPost.food_name}</span>
                  </div>
                  <div className="detail-row">
                    <label>점수:</label>
                    <span
                      className={`score-badge ${getScoreColor(
                        selectedPost.score
                      )}`}
                    >
                      {selectedPost.score}점
                    </span>
                  </div>
                  <div className="detail-row">
                    <label>상태:</label>
                    <span
                      className={selectedPost.is_public ? "public" : "hidden"}
                    >
                      {selectedPost.is_public ? "공개" : "숨김"}
                    </span>
                  </div>
                  <div className="detail-row">
                    <label>좋아요:</label>
                    <span>❤️ {selectedPost.like_count}</span>
                  </div>
                  <div className="detail-row">
                    <label>신고:</label>
                    <span
                      className={selectedPost.report_count > 0 ? "warning" : ""}
                    >
                      {selectedPost.report_count}건
                    </span>
                  </div>
                </div>
                <div className="detail-row full">
                  <label>내용:</label>
                  <p className="post-content">{selectedPost.comment}</p>
                </div>
                {selectedPost.image_url && (
                  <div className="detail-row full">
                    <label>이미지:</label>
                    <img src={selectedPost.image_url} alt="게시글 이미지" />
                  </div>
                )}
                <div className="detail-row full">
                  <label>작성일:</label>
                  <span>
                    {new Date(selectedPost.created_at).toLocaleString("ko-KR")}
                  </span>
                </div>

                {/* 게시글 액션 버튼 */}
                <div className="post-actions">
                  <button
                    onClick={() => handleEditPost(selectedPost)}
                    className="edit-btn"
                  >
                    ✏️ 수정
                  </button>
                  <button
                    onClick={() => handleToggleVisibility(selectedPost)}
                    className={selectedPost.is_public ? "hide-btn" : "show-btn"}
                  >
                    {selectedPost.is_public ? "🙈 숨김" : "👁️ 공개"}
                  </button>
                  <button
                    onClick={() => handleDeletePost(selectedPost.id)}
                    className="delete-btn"
                  >
                    🗑️ 삭제
                  </button>
                </div>
              </div>

              {/* 댓글 섹션 */}
              <div className="comments-section">
                <div className="detail-section-header">
                  <h3>💬 댓글 ({comments.length}개)</h3>
                </div>

                {commentsLoading ? (
                  <div className="comments-loading">댓글 로딩 중...</div>
                ) : comments.length === 0 ? (
                  <div className="no-comments">등록된 댓글이 없습니다.</div>
                ) : (
                  <div className="comments-list">
                    {comments.map((comment) => (
                      <div key={comment.id} className="comment-item">
                        <div className="comment-header">
                          <span className="comment-author">
                            {comment.nickname ||
                              comment.users?.nickname ||
                              "익명"}
                          </span>
                          <span className="comment-date">
                            {formatDate(comment.created_at)}
                          </span>
                        </div>
                        <div className="comment-content">{comment.content}</div>
                        <div className="comment-actions">
                          <button
                            onClick={() => handleEditComment(comment)}
                            className="edit-comment-btn"
                          >
                            수정
                          </button>
                          <button
                            onClick={() => handleDeleteComment(comment.id)}
                            className="delete-comment-btn"
                          >
                            삭제
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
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

      {/* 게시글 수정 모달 */}
      {modalMode === "editPost" && editingPost && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>✏️ 게시글 수정</h2>
              <button className="close-btn" onClick={closeModal}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="edit-form">
                <div className="form-group">
                  <label>음식명</label>
                  <input
                    type="text"
                    value={editForm.food_name}
                    onChange={(e) =>
                      setEditForm({ ...editForm, food_name: e.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label>내용</label>
                  <textarea
                    value={editForm.comment}
                    onChange={(e) =>
                      setEditForm({ ...editForm, comment: e.target.value })
                    }
                    rows={5}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={handleSavePost} className="save-btn">
                💾 저장
              </button>
              <button onClick={closeModal} className="cancel-btn">
                취소
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 댓글 수정 모달 */}
      {modalMode === "editComment" && editingComment && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>✏️ 댓글 수정</h2>
              <button className="close-btn" onClick={closeModal}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="edit-form">
                <div className="form-group">
                  <label>댓글 내용</label>
                  <textarea
                    value={editCommentContent}
                    onChange={(e) => setEditCommentContent(e.target.value)}
                    rows={4}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={handleSaveComment} className="save-btn">
                💾 저장
              </button>
              <button
                onClick={() => {
                  setModalMode("view");
                  setEditingComment(null);
                }}
                className="cancel-btn"
              >
                취소
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminPosts;
