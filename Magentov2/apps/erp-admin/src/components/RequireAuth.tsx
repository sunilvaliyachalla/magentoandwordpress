import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { Spin } from 'antd';
import { useSession } from '../hooks/useSession';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { data, isLoading } = useSession();
  if (isLoading) return <Spin fullscreen />;
  if (!data) return <Navigate to="/login" replace />;
  return <>{children}</>;
}
