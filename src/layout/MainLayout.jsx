import { Outlet } from 'react-router-dom';
import BottomNav from '../components/BottomNav';

const MainLayout = () => {
  return (
    <div className="bg-surface-container-low text-on-surface min-h-screen flex justify-center antialiased font-body">
      <div className="w-full max-w-md min-h-[100dvh] bg-surface-container-lowest flex flex-col relative shadow-sm overflow-hidden pb-[76px]">
        {/* pb-[76px]는 BottomNav 높이만큼 컴포넌트 콘텐츠가 가려지는 것을 방지 */}
        <Outlet />
        <BottomNav />
      </div>
    </div>
  );
};

export default MainLayout;
