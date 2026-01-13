import { useState, useEffect } from "react";
import * as adminApi from "../../services/adminApi";
import "./AdminReports.scss";

function AdminReports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("PENDING");

  useEffect(() => {
    loadReports();
  }, [filter]);

  const loadReports = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getReports(
        filter === "ALL" ? undefined : filter
      );
      setReports(data || []);
      setLoading(false);
    } catch (error) {
      console.error("신고 목록 로드 실패:", error);
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (reportId, newStatus) => {
    const action =
      newStatus === "REVIEWED"
        ? "검토 완료"
        : newStatus === "HIDDEN"
        ? "게시글 숨김"
        : "기각";
    if (!confirm(`이 신고를 "${action}" 처리하시겠습니까?`)) return;
    try {
      await adminApi.updateReportStatus(reportId, newStatus);
      alert(`신고 ${action} 처리 완료`);
      loadReports();
    } catch (error) {
      console.error("신고 처리 실패:", error);
    }
  };

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleString("ko-KR", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

  const getStatusBadge = (status) => {
    const badges = {
      PENDING: { label: "대기중", color: "yellow" },
      REVIEWED: { label: "검토완료", color: "green" },
      HIDDEN: { label: "숨김처리", color: "red" },
    };
    return badges[status] || { label: status, color: "gray" };
  };

  return (
    <div className="admin-reports">
      <div className="page-header">
        <h1>🚨 신고 관리</h1>
        <div className="filter-tabs">
          {["PENDING", "REVIEWED", "HIDDEN", "ALL"].map((s) => (
            <button
              key={s}
              className={filter === s ? "active" : ""}
              onClick={() => setFilter(s)}
            >
              {s === "PENDING"
                ? "대기중"
                : s === "REVIEWED"
                ? "검토완료"
                : s === "HIDDEN"
                ? "숨김처리"
                : "전체"}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="loading">로딩 중...</div>
      ) : reports.length === 0 ? (
        <div className="empty">신고 내역이 없습니다.</div>
      ) : (
        <div className="reports-list">
          {reports.map((report) => (
            <div key={report.id} className="report-item">
              <div className="report-header">
                <span
                  className={`status-badge ${
                    getStatusBadge(report.status).color
                  }`}
                >
                  {getStatusBadge(report.status).label}
                </span>
                <span className="post-info">
                  📝 {report.feed_posts?.food_name || "삭제된 게시글"}: "
                  {report.feed_posts?.comment?.substring(0, 20) || ""}"
                </span>
                <span className="date">{formatDate(report.created_at)}</span>
              </div>
              <div className="report-body">
                <p>
                  <strong>신고자:</strong> {report.reporter?.nickname || "익명"}
                </p>
                <p>
                  <strong>사유:</strong> {report.reason}
                </p>
              </div>
              {report.status === "PENDING" && (
                <div className="actions">
                  <button
                    onClick={() => handleUpdateStatus(report.id, "REVIEWED")}
                    className="btn reviewed"
                  >
                    검토 완료
                  </button>
                  <button
                    onClick={() => handleUpdateStatus(report.id, "HIDDEN")}
                    className="btn hidden"
                  >
                    게시글 숨김
                  </button>
                  <button
                    onClick={() => handleUpdateStatus(report.id, "REVIEWED")}
                    className="btn dismiss"
                  >
                    기각
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default AdminReports;
