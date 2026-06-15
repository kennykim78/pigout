import { Navigate, Outlet } from "react-router-dom";

const RequireAdmin = () => {
  const adminKey = sessionStorage.getItem("adminKey");

  if (!adminKey) {
    return <Navigate to="/admin/login" replace />;
  }

  return <Outlet />;
};

export default RequireAdmin;
