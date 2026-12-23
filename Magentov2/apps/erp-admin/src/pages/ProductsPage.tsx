import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Button, Card, Form, Input, InputNumber, Modal, Space, Table, Tag } from 'antd';
import type { RestProduct } from '@magentov2/shared-types';
import { formatDate } from '@magentov2/shared-utils';
import { errorMessage } from '../services/rest/http';
import { bulkUpsertProducts, listProducts, updateProduct } from '../services/rest/products';

const BULK_EXAMPLE = `[
  { "sku": "24-MB01", "price": 34 },
  { "sku": "24-MB04", "price": 32 }
]`;

export function ProductsPage() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<RestProduct | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkJson, setBulkJson] = useState(BULK_EXAMPLE);

  const { data, isFetching } = useQuery({
    queryKey: ['products', search, page],
    queryFn: () =>
      listProducts({
        pageSize: 20,
        currentPage: page,
        filterGroups: search
          ? [[
              { field: 'name', value: `%${search}%`, conditionType: 'like' },
              { field: 'sku', value: `%${search}%`, conditionType: 'like' },
            ]]
          : undefined,
        sortOrders: [{ field: 'updated_at', direction: 'DESC' }],
      }),
    placeholderData: keepPreviousData,
  });

  const save = useMutation({
    mutationFn: (values: { name: string; price: number }) => updateProduct(editing!.sku, values),
    onSuccess: () => {
      message.success('Product saved');
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ['products'] });
    },
    onError: (err) => message.error(errorMessage(err)),
  });

  const bulk = useMutation({
    mutationFn: () => bulkUpsertProducts(JSON.parse(bulkJson) as Partial<RestProduct>[]),
    onSuccess: (res) => {
      message.success(`Queued ${res.request_items.length} updates (bulk ${res.bulk_uuid})`);
      setBulkOpen(false);
    },
    onError: (err) => message.error(errorMessage(err)),
  });

  return (
    <Card
      title="Products"
      extra={
        <Space>
          <Input.Search
            placeholder="Name or SKU"
            allowClear
            onSearch={(v) => {
              setSearch(v.trim());
              setPage(1);
            }}
          />
          <Button onClick={() => setBulkOpen(true)}>Bulk update (JSON)</Button>
        </Space>
      }
    >
      <Table<RestProduct>
        rowKey="sku"
        loading={isFetching}
        dataSource={data?.items ?? []}
        pagination={{ current: page, pageSize: 20, total: data?.total_count, onChange: setPage, showSizeChanger: false }}
        columns={[
          { title: 'SKU', dataIndex: 'sku' },
          { title: 'Name', dataIndex: 'name' },
          { title: 'Type', dataIndex: 'type_id' },
          { title: 'Price', dataIndex: 'price', align: 'right', render: (v: number) => v?.toFixed(2) },
          {
            title: 'Status',
            dataIndex: 'status',
            render: (s: number) => (s === 1 ? <Tag color="green">Enabled</Tag> : <Tag>Disabled</Tag>),
          },
          { title: 'Updated', dataIndex: 'updated_at', render: (v: string) => formatDate(v) },
          { title: '', render: (_, row) => <Button size="small" onClick={() => setEditing(row)}>Edit</Button> },
        ]}
      />

      <Modal
        title={`Edit ${editing?.sku ?? ''}`}
        open={!!editing}
        onCancel={() => setEditing(null)}
        destroyOnHidden
        footer={null}
      >
        {editing && (
          <Form layout="vertical" initialValues={editing} onFinish={(v) => save.mutate(v)}>
            <Form.Item name="name" label="Name" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="price" label="Price" rules={[{ required: true }]}>
              <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
            </Form.Item>
            <Button type="primary" htmlType="submit" loading={save.isPending}>
              Save
            </Button>
          </Form>
        )}
      </Modal>

      <Modal
        title="Bulk update products"
        open={bulkOpen}
        onCancel={() => setBulkOpen(false)}
        onOk={() => bulk.mutate()}
        okText="Queue update"
        confirmLoading={bulk.isPending}
      >
        <p>
          Paste a JSON array of products. Magento queues them in RabbitMQ and applies them in the
          background, so the storefront stays fast.
        </p>
        <Input.TextArea rows={10} value={bulkJson} onChange={(e) => setBulkJson(e.target.value)} />
      </Modal>
    </Card>
  );
}
