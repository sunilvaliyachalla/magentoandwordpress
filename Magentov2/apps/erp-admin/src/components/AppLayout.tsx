import { Outlet, useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Layout, Menu, Typography } from 'antd';
import { useSession } from '../hooks/useSession';
import { logout } from '../services/rest/auth';

const NAV = [
  { key: '/', label: 'Dashboard' },
  { key: '/products', label: 'Products' },
  { key: '/inventory', label: 'Inventory' },
  { key: '/orders', label: 'Orders' },
  { key: '/customers', label: 'Customers' },
];

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { data: session } = useSession();

  const signOut = async () => {
    await logout();
    queryClient.clear();
    navigate('/login');
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Sider breakpoint="lg" collapsedWidth={0}>
        <Typography.Title level={4} style={{ color: '#fff', padding: '16px 24px', margin: 0 }}>
          Magentov2 ERP
        </Typography.Title>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          items={NAV}
          onClick={({ key }) => navigate(key)}
        />
      </Layout.Sider>
      <Layout>
        <Layout.Header
          style={{ background: '#fff', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 16 }}
        >
          <span>{session?.username}</span>
          <Button onClick={signOut}>Sign out</Button>
        </Layout.Header>
        <Layout.Content style={{ margin: 24 }}>
          <Outlet />
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
