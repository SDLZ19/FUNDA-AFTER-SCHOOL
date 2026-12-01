import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import type { Permission } from '../../types';

interface Props {
  perm: Permission;
}

export default function RequirePermission({ perm }: Props) {
  const { user, can } = useAuthStore();

  if (!user) return <Navigate to="/login" replace />;
  if (!can(perm)) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
