import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import * as adminApi from "../../services/adminApi";
import "./AdminDashboard.scss";

function AdminDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    totalUsers: 0,
    todayUsers: 0,
    totalPosts: 0,
    todayPosts: 0,
    totalComments: 0,
    pendingReports: 0,
    totalFoodRules: 0,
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
        totalAnalysisCache: data.totalAnalysisCache || 0,
        totalMedicineCache: data.totalMedicineCache || 0,
      });
      setRecentActivity(data.recentActivity || []);
      setLoading(false);
    } catch (error) {
      console.error("대시보드 데이터 로드 실패:", error);
      setStats({
        totalUsers: 0,
        todayUsers: 0,
        totalPosts: 0,
        todayPosts: 0,
        totalComments: 0,
        pendingReports: 0,
        totalFoodRules: 0,
        totalAnalysisCache: 0,
        totalMedicineCache: 0,
      });
      setRecentActivity([]);
      setLoading(false);
    }
  };

  const StatCard = ({ icon, title, value, subValue, color, onClick }) => (
    <div className={`stat-card ${color}`} onClick={onClick}>
      <div className="stat-icon">{icon}</div>
      <div className="stat-content">
        <div className="stat-value">{value.toLocaleString()}</div>
        <div className="stat-title">{title}</div>
        {subValue && <div className="stat-sub">{subValue}</div>}
      </div>
      {onClick && <div className="stat-arrow">→</div>}
    </div>
  );

  const QuickLink = ({ icon, title, description, path, color }) => (
    <div className={`quick-link ${color}`} onClick={() => navigate(path)}>
      <div className="quick-icon">{icon}</div>
      <div className="quick-content">
        <h4>{title}</h4>
        <p>{description}</p>
      </div>
      <span className="arrow">→</span>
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
        <h1>📊 관리자 대시보드</h1>
        <p>PigOut 서비스 현황을 한눈에 확인하세요</p>
        <button className="refresh-btn" onClick={loadDashboardData}>
          🔄 새로고침
        </button>
      </div>

      {/* 사용자 & 커뮤니티 섹션 */}
      <section className="stats-section">
        <h2>👥 사용자 & 커뮤니티</h2>
        <div className="stats-grid">
          <StatCard
            icon="👥"
            title="총 사용자"
            value={stats.totalUsers}
            subValue={`오늘 +${stats.todayUsers}명`}
            color="blue"
            onClick={() => navigate("/admin/users")}
          />
          <StatCard
            icon="📝"
            title="게시글"
            value={stats.totalPosts}
            subValue={`오늘 +${stats.todayPosts}개`}
            color="green"
            onClick={() => navigate("/admin/posts")}
          />
          <StatCard
            icon="💬"
            title="댓글"
            value={stats.totalComments}
            color="purple"
            onClick={() => navigate("/admin/posts")}
          />
          <StatCard
            icon="🚨"
            title="미처리 신고"
            value={stats.pendingReports}
            color={stats.pendingReports > 0 ? "red" : "gray"}
            onClick={() => navigate("/admin/reports")}
          />
        </div>
      </section>

      {/* 분석 & 데이터 섹션 */}
      <section className="stats-section">
        <h2>🔬 분석 & 데이터</h2>
        <div className="stats-grid">
          <StatCard
            icon="🔬"
            title="분석 기록"
            value={stats.totalAnalysisCache}
            subValue="빠른분석 + 심화분석"
            color="pink"
            onClick={() => navigate("/admin/deep-analysis")}
          />
          <StatCard
            icon="💊"
            title="약물 상호작용"
            value={stats.totalMedicineCache}
            subValue="검색/분석 캐시"
            color="cyan"
            onClick={() => navigate("/admin/medicine-cache")}
          />
          <StatCard
            icon="📋"
            title="음식 룰베이스"
            value={stats.totalFoodRules}
            subValue="사전 등록 음식 데이터"
            color="orange"
            onClick={() => navigate("/admin/food-rules")}
          />
          <StatCard
            icon="🎯"
            title="추천 관리"
            value="-"
            subValue="일일추천 & 밸런스게임"
            color="teal"
            onClick={() => navigate("/admin/recommendation")}
          />
        </div>
      </section>

      {/* 빠른 이동 */}
      <section className="quick-links-section">
        <h2>⚡ 빠른 이동</h2>
        <div className="quick-links-grid">
          <QuickLink
            icon="👥"
            title="사용자 관리"
            description="회원 정보 조회, 수명 상태, 활동 내역 확인"
            path="/admin/users"
            color="blue"
          />
          <QuickLink
            icon="🔬"
            title="심화분석 관리"
            description="빠른분석/심화분석 결과 조회 및 캐시 관리"
            path="/admin/deep-analysis"
            color="pink"
          />
          <QuickLink
            icon="💊"
            title="약물 상호작용"
            description="의약품 검색 및 상호작용 분석 기록"
            path="/admin/medicine-cache"
            color="cyan"
          />
          <QuickLink
            icon="🎯"
            title="추천 관리"
            description="일일 추천, 전역 캐시, 밸런스 게임 관리"
            path="/admin/recommendation"
            color="teal"
          />
          <QuickLink
            icon="📋"
            title="음식 룰베이스"
            description="사전 등록 음식 데이터 CRUD"
            path="/admin/food-rules"
            color="orange"
          />
          <QuickLink
            icon="🚨"
            title="신고 처리"
            description={`대기 중인 신고 ${stats.pendingReports}건`}
            path="/admin/reports"
            color={stats.pendingReports > 0 ? "red" : "gray"}
          />
        </div>
      </section>

      {/* 최근 활동 */}
      {recentActivity.length > 0 && (
        <section className="activity-section">
          <h2>📋 최근 활동</h2>
          <div className="activity-list">
            {recentActivity.map((activity, index) => (
              <div key={index} className={`activity-item ${activity.type}`}>
                <span className="activity-icon">
                  {activity.type === "user" && "👤"}
                  {activity.type === "post" && "📝"}
                  {activity.type === "comment" && "💬"}
                  {activity.type === "report" && "🚨"}
                  {activity.type === "analysis" && "🔬"}
                </span>
                <span className="activity-message">{activity.message}</span>
                <span className="activity-time">{activity.time}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default AdminDashboard;
