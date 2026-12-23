import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Card, Input, InputNumber, Table } from 'antd';
import type { SourceItem } from '@magentov2/shared-types';
import { StockBadge } from '@magentov2/ui-kit';
import { errorMessage } from '../services/rest/http';
import { listSourceItems, saveSourceItems } from '../services/rest/inventory';

export function InventoryPage() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [sku, setSku] = useState('');
  const [page, setPage] = useState(1);

  const { data, isFetching } = useQuery({
    queryKey: ['source-items', sku, page],
    queryFn: () =>
      listSourceItems({
        pageSize: 25,
        currentPage: page,
        filterGroups: sku ? [[{ field: 'sku', value: `%${sku}%`, conditionType: 'like' }]] : undefined,
      }),
    // Stock changes all the time; keep it live.
    refetchInterval: 30_000,
  });

  const save = useMutation({
    mutationFn: (item: SourceItem) => saveSourceItems([item]),
    onSuccess: () => {
      message.success('Stock updated');
      void queryClient.invalidateQueries({ queryKey: ['source-items'] });
    },
    onError: (err) => message.error(errorMessage(err)),
  });

  return (
    <Card
      title="Inventory (Multi-Source Inventory)"
      extra={<Input.Search placeholder="SKU" allowClear onSearch={(v) => { setSku(v.trim()); setPage(1); }} />}
    >
      <Table<SourceItem>
        rowKey={(r) => `${r.sku}@${r.source_code}`}
        loading={isFetching}
        dataSource={data?.items ?? []}
        pagination={{ current: page, pageSize: 25, total: data?.total_count, onChange: setPage, showSizeChanger: false }}
        columns={[
          { title: 'SKU', dataIndex: 'sku' },
          { title: 'Source', dataIndex: 'source_code' },
          {
            title: 'Status',
            dataIndex: 'status',
            render: (s: number) => <StockBadge status={s === 1 ? 'IN_STOCK' : 'OUT_OF_STOCK'} />,
          },
          {
            title: 'Quantity',
            dataIndex: 'quantity',
            render: (qty: number, row) => (
              <InputNumber
                min={0}
                defaultValue={qty}
                onPressEnter={(e) => {
                  const quantity = Number((e.target as HTMLInputElement).value);
                  save.mutate({ ...row, quantity, status: quantity > 0 ? 1 : 0 });
                }}
              />
            ),
          },
        ]}
      />
      <p style={{ color: '#888' }}>Change a quantity and press Enter to save it.</p>
    </Card>
  );
}
