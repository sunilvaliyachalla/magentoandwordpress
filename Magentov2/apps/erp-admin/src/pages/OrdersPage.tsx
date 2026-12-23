import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Button, Card, Popconfirm, Select, Space, Table, Tag } from 'antd';
import type { RestOrder } from '@magentov2/shared-types';
import { formatDate, formatMoney, ORDER_STATE_LABELS } from '@magentov2/shared-utils';
import { errorMessage } from '../services/rest/http';
import { invoiceOrder, listOrders, refundOrder, shipOrder } from '../services/rest/orders';

type Action = 'invoice' | 'ship' | 'refund';
const ACTIONS: Record<Action, (id: number) => Promise<number>> = {
  invoice: invoiceOrder,
  ship: shipOrder,
  refund: refundOrder,
};

export function OrdersPage() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [state, setState] = useState<string | undefined>();
  const [page, setPage] = useState(1);

  const { data, isFetching } = useQuery({
    queryKey: ['orders', state, page],
    queryFn: () =>
      listOrders({
        pageSize: 20,
        currentPage: page,
        filterGroups: state ? [[{ field: 'state', value: state }]] : undefined,
        sortOrders: [{ field: 'created_at', direction: 'DESC' }],
      }),
    placeholderData: keepPreviousData,
  });

  const run = useMutation({
    mutationFn: ({ action, id }: { action: Action; id: number }) => ACTIONS[action](id),
    onSuccess: (_, { action }) => {
      message.success(`Order ${action} done`);
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (err) => message.error(errorMessage(err)),
  });

  return (
    <Card
      title="Orders"
      extra={
        <Select
          allowClear
          placeholder="Filter by state"
          style={{ width: 200 }}
          options={Object.entries(ORDER_STATE_LABELS).map(([value, label]) => ({ value, label }))}
          onChange={(v) => {
            setState(v);
            setPage(1);
          }}
        />
      }
    >
      <Table<RestOrder>
        rowKey="entity_id"
        loading={isFetching}
        dataSource={data?.items ?? []}
        pagination={{ current: page, pageSize: 20, total: data?.total_count, onChange: setPage, showSizeChanger: false }}
        columns={[
          { title: 'Order', dataIndex: 'increment_id', render: (v: string) => `#${v}` },
          { title: 'Date', dataIndex: 'created_at', render: (v: string) => formatDate(v) },
          {
            title: 'Customer',
            render: (_, o) => `${o.customer_firstname ?? ''} ${o.customer_lastname ?? ''} (${o.customer_email})`,
          },
          {
            title: 'State',
            dataIndex: 'state',
            render: (s: string) => <Tag>{ORDER_STATE_LABELS[s] ?? s}</Tag>,
          },
          {
            title: 'Total',
            align: 'right',
            render: (_, o) => formatMoney({ value: o.grand_total, currency: o.order_currency_code }),
          },
          {
            title: 'Actions',
            render: (_, o) => (
              <Space>
                {(['invoice', 'ship', 'refund'] as Action[]).map((action) => (
                  <Popconfirm
                    key={action}
                    title={`${action[0]!.toUpperCase()}${action.slice(1)} order #${o.increment_id}?`}
                    onConfirm={() => run.mutate({ action, id: o.entity_id })}
                  >
                    <Button size="small" danger={action === 'refund'}>
                      {action}
                    </Button>
                  </Popconfirm>
                ))}
              </Space>
            ),
          },
        ]}
      />
    </Card>
  );
}
