import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Card, Input, Table } from 'antd';
import type { RestCustomer } from '@magentov2/shared-types';
import { formatDate } from '@magentov2/shared-utils';
import { searchCustomers } from '../services/rest/customers';

export function CustomersPage() {
  const [email, setEmail] = useState('');
  const [page, setPage] = useState(1);

  const { data, isFetching } = useQuery({
    queryKey: ['customers', email, page],
    queryFn: () =>
      searchCustomers({
        pageSize: 20,
        currentPage: page,
        filterGroups: email ? [[{ field: 'email', value: `%${email}%`, conditionType: 'like' }]] : undefined,
        sortOrders: [{ field: 'created_at', direction: 'DESC' }],
      }),
    placeholderData: keepPreviousData,
  });

  return (
    <Card
      title="Customers"
      extra={<Input.Search placeholder="Email" allowClear onSearch={(v) => { setEmail(v.trim()); setPage(1); }} />}
    >
      <Table<RestCustomer>
        rowKey="id"
        loading={isFetching}
        dataSource={data?.items ?? []}
        pagination={{ current: page, pageSize: 20, total: data?.total_count, onChange: setPage, showSizeChanger: false }}
        columns={[
          { title: 'ID', dataIndex: 'id' },
          { title: 'Name', render: (_, c) => `${c.firstname} ${c.lastname}` },
          { title: 'Email', dataIndex: 'email' },
          { title: 'Joined', dataIndex: 'created_at', render: (v: string) => formatDate(v) },
        ]}
      />
    </Card>
  );
}
