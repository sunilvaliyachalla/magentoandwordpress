import { useQueries } from '@tanstack/react-query';
import { Card, Col, Row, Statistic } from 'antd';
import { searchCustomers } from '../services/rest/customers';
import { listOrders } from '../services/rest/orders';
import { listProducts } from '../services/rest/products';

// Each card asks Magento for one row and reads total_count.
export function DashboardPage() {
  const [products, orders, pending, customers] = useQueries({
    queries: [
      { queryKey: ['count', 'products'], queryFn: () => listProducts({ pageSize: 1 }) },
      { queryKey: ['count', 'orders'], queryFn: () => listOrders({ pageSize: 1 }) },
      {
        queryKey: ['count', 'orders', 'processing'],
        queryFn: () =>
          listOrders({ pageSize: 1, filterGroups: [[{ field: 'state', value: 'processing' }]] }),
      },
      { queryKey: ['count', 'customers'], queryFn: () => searchCustomers({ pageSize: 1 }) },
    ],
  });

  const cards = [
    { title: 'Products', q: products },
    { title: 'Orders', q: orders },
    { title: 'Orders to fulfil', q: pending },
    { title: 'Customers', q: customers },
  ];

  return (
    <Row gutter={[16, 16]}>
      {cards.map(({ title, q }) => (
        <Col xs={24} sm={12} lg={6} key={title}>
          <Card>
            <Statistic title={title} value={q.data?.total_count ?? '—'} loading={q.isLoading} />
          </Card>
        </Col>
      ))}
    </Row>
  );
}
