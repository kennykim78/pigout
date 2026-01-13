import { useState, useEffect } from "react";
import "./AdminComments.scss";

function AdminComments() {
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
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
      // 데모 데이터
      setTimeout(() => {
        const demoComments = [
          {
            id: "c1",
            post_id: "p1",
            user_id: "u2",
            nickname: "건강지키미",
            content: "김치찌개 맛있어 보여요! 저도 먹고 싶네요 ㅎㅎ",
            post_food: "김치찌개",
            created_at: "2026-01-13T11:00:00Z",
          },
          {
            id: "c2",
            post_id: "p1",
            user_id: "u3",
            nickname: "맛있는인생",
            content: "나트륨 걱정된다면 물 많이 드세요!",
            post_food: "김치찌개",
            created_at: "2026-01-13T11:30:00Z",
          },
          {
            id: "c3",
            post_id: "p2",
            user_id: "u1",
            nickname: "돼지러버",
            content: "연어 샐러드 저도 좋아해요! 어디서 드셨어요?",
            post_food: "연어 샐러드",
            created_at: "2026-01-12T16:00:00Z",
          },
          {
            id: "c4",
            post_id: "p2",
            user_id: "u4",
            nickname: "다이어트중",
            content: "칼로리 정보 알려주실 수 있나요?",
            post_food: "연어 샐러드",
            created_at: "2026-01-12T16:15:00Z",
          },
          {
            id: "c5",
            post_id: "p3",
            user_id: "u5",
            nickname: "약먹는돼지",
            content: "야식 ㅋㅋㅋ 공감합니다",
            post_food: "치킨",
            created_at: "2026-01-12T00:10:00Z",
          },
        ];
        setComments(demoComments);
        setPagination((prev) => ({ ...prev, total: 234 }));
        setLoading(false);
      }, 300);
    } catch (error) {
      console.error("댓글 목록 로드 실패:", error);
      setLoading(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!confirm("이 댓글을 삭제하시겠습니까?")) return;
    try {
      alert("댓글 삭제 완료 (데모)");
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
    return (
      c.nickname?.toLowerCase().includes(search) ||
      c.content?.toLowerCase().includes(search) ||
      c.post_food?.toLowerCase().includes(search)
    );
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
      </div>

      {loading ? (
        <div className="loading">로딩 중...</div>
      ) : (
        <div className="comments-list">
          {filteredComments.map((comment) => (
            <div key={comment.id} className="comment-item">
              <div className="comment-header">
                <span className="nickname">{comment.nickname}</span>
                <span className="post-food">📝 {comment.post_food}</span>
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
