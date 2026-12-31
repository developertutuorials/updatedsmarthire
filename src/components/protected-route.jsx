/* eslint-disable react/prop-types */
import { Navigate, useLocation } from "react-router-dom";
import { useUser } from "@/auth/session";

const ProtectedRoute = ({ children }) => {
  const { isSignedIn, isLoaded, user } = useUser();
  const { pathname } = useLocation();

  if (!isLoaded) return <p role="status">Loading your session…</p>;
  if (!isSignedIn) return <Navigate replace to="/?sign-in=true" />;
  if (!user.role && pathname !== "/onboarding") return <Navigate replace to="/onboarding" />;

  return children;
};

export default ProtectedRoute;
