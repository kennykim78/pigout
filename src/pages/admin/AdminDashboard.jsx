import { useState, useEffect } from "react";
import * as adminApi from "../../services/adminApi";
import "./AdminDashboard.scss";

function AdminDashboard() {
  const [stats, setStats] = useState({
    totalUsers: 0,
    todayUsers: 0,
    totalPosts: 0,
    todayPosts: 0,
    totalComments: 0,
    pendingReports: 0,
    totalFoodRules: 0,
    totalFoodCache: 0,
    totalAnalysisCache: 0,
    totalMedicineCache: 0,
  });
  const [loading, setLoading] = useState(true);
  const [recentActivity, setRecentActivity] = useState([]);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getDashboard();
      setStats({
        totalUsers: data.totalUsers || 0,
        todayUsers: data.todayUsers || 0,
        totalPosts: data.totalPosts || 0,
        todayPosts: data.todayPosts || 0,
        totalComments: data.totalComments || 0,
        pendingReports: data.pendingReports || 0,
        totalFoodRules: data.totalFoodRules || 0,
        totalFoodCache: data.totalFoodCache || 0,
        totalAnalysisCache: data.totalAnalysisCache || 0,
        totalMedicineCache: data.totalMedicineCache || 0,
      });
      setRecentActivity(data.recentActivity || []);
      setLoading(false);
    } catch (error) {
      console.error("대시보드 데이터 로드 실패:", error);
      // API 오류 시 기본 데모 데이터 표시
      setStats({
        totalUsers: 0,
        todayUsers: 0,
        totalPosts: 0,
        todayPosts: 0,
        totalComments: 0,
        pendingReports: 0,
        totalFoodRules: 0,
        totalFoodCache: 0,
        totalAnalysisCache: 0,
        totalMedicineCache: 0,
      });
      setRecentActivity([]);
      setLoading(false);
    }
  };

  const StatCard = ({ icon, title, value, subValue, color }) => (
    <div className={`stat-card ${color}`}>
      <div className="stat-icon">{icon}</div>
      <div className="stat-content">
        <div className="stat-value">{value.toLocaleString()}</div>
        <div className="stat-title">{title}</div>
        {subValue && <div className="stat-sub">{subValue}</div>}
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="admin-dashboard loading">
        <div className="loading-spinner">데이터 로딩 중...</div>
      </div>
    );
  }

  return (
    <div className="admin-dashboard">
      <div className="dashboard-header">
        <h1>📊 대시보드</h1>
        <p>PigOut 관리자 현황</p>
      </div>

      {/* 주요 통계 */}
      <section className="stats-section">
        <h2>사용자 & 커뮤니티</h2>
        <div className="stats-grid">
          <StatCard
            icon="👥"
            title="총 사용자"
            value={stats.totalUsers}
            subValue={`오늘 +${stats.todayUsers}명`}
            color="blue"
          />
          <StatCard
            icon="📝"
            title="게시글"
            value={stats.totalPosts}
            subValue={`오늘 +${stats.todayPosts}개`}
            color="green"
          />
          <StatCard
            icon="💬"
            title="댓글"
            value={stats.totalComments}
            color="purple"
          />
          <StatCard
            icon="🚨"
            title="미처리 신고"
            value={stats.pendingReports}
            color="red"
          />
        </div>
      </section>

      {/* 캐시 통계 */}
      <section className="stats-section">
        <h2>캐시 & 데이터</h2>
        <div className="stats-grid">
          <StatCard
            icon="📋"
            title="음식 룰베이스"
            value={stats.totalFoodRules}
            subValue="115가지 사전 등록"
            color="orange"
          />
          <StatCard
            icon="🍔"
            title="음식 캐시"
            value={stats.totalFoodCache}
            color="teal"
          />
          <StatCard
            icon="🤖"
            title="AI 분석 캐시"
            value={stats.totalAnalysisCache}
            color="pink"
          />
          <StatCard
            icon="💊"
            title="의약품 캐시"
            value={stats.totalMedicineCache}
            color="cyan"
          />
        </div>
      </section>

      {/* 최근 활동 */}
      <section className="activity-section">
        <h2>최근 활동</h2>
        <div className="activity-list">
          {recentActivity.map((activity, index) => (
            <div key={index} className={`activity-item ${activity.type}`}>
              <span className="activity-icon">
                {activity.type === "user" && "👤"}
                {activity.type === "post" && "📝"}
                {activity.type === "comment" && "💬"}
                {activity.type === "report" && "🚨"}
                {activity.type === "analysis" && "🤖"}
              </span>
              <span className="activity-message">{activity.message}</span>
              <span className="activity-time">{activity.time}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 빠른 액션 */}
      <section className="quick-actions">
        <h2>빠른 작업</h2>
        <div className="actions-grid">
          <button
            className="action-btn"
            onClick={() => (window.location.href = "/admin/users")}
          >
            👥 사용자 관리
          </button>
          <button
            className="action-btn"
            onClick={() => (window.location.href = "/admin/reports")}
          >
            🚨 신고 처리 ({stats.pendingReports})
          </button>
          <button
            className="action-btn"
            onClick={() => (window.location.href = "/admin/food-rules")}
          >
            📋 음식 룰베이스
          </button>
          <button className="action-btn" onClick={loadDashboardData}>
            🔄 새로고침
          </button>
        </div>
      </section>
    </div>
  );
}

export default AdminDashboard;
