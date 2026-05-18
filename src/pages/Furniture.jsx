import { useState, useEffect } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, Select, DatePicker, Tag, Space, Typography, message, Spin, Row, Col, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { api } from '../api';
import dayjs from 'dayjs';

const { Title } = Typography;

const categoryOptions = [
  { value: '家具', label: '家具' },
  { value: '家电', label: '家电' },
  { value: '卫浴', label: '卫浴' },
  { value: '其他', label: '其他' },
];

const conditionMap = {
  new: { color: 'green', text: '全新' },
  good: { color: 'blue', text: '良好' },
  fair: { color: 'orange', text: '一般' },
  damaged: { color: 'red', text: '损坏' },
};

export default function Furniture() {
  const [items, setItems] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form] = Form.useForm();
  const [filters, setFilters] = useState({});

  const fetchData = () => {
    setLoading(true);
    Promise.all([
      api.getFurniture(filters),
      api.getRooms(),
    ]).then(([items, rooms]) => {
      setItems(items);
      setRooms(rooms);
    }).finally(() => setLoading(false));
  };

  useEffect(() => { fetchData(); }, [filters]);

  const handleSave = async () => {
    const values = await form.validateFields();
    const data = { ...values };
    if (data.purchase_date) data.purchase_date = data.purchase_date.format('YYYY-MM-DD');
    try {
      if (editing) {
        await api.updateFurniture(editing.id, data);
        message.success('物品已更新');
      } else {
        await api.createFurniture(data);
        message.success('物品已添加');
      }
      setModalOpen(false);
      fetchData();
    } catch (e) {
      message.error(e.message);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.deleteFurniture(id);
      message.success('物品已删除');
      fetchData();
    } catch (e) {
      message.error(e.message);
    }
  };

  const openAdd = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ category: '其他', quantity: 1, condition: 'good' });
    setModalOpen(true);
  };

  const openEdit = (record) => {
    setEditing(record);
    const data = {
      ...record,
      purchase_date: record.purchase_date ? dayjs(record.purchase_date) : null,
    };
    form.setFieldsValue(data);
    setModalOpen(true);
  };

  const columns = [
    { title: '房间', dataIndex: 'room_name', key: 'room_name', width: 90 },
    { title: '物品名称', dataIndex: 'name', key: 'name', width: 120 },
    {
      title: '分类', dataIndex: 'category', key: 'category', width: 80,
      render: (v) => <Tag>{v}</Tag>
    },
    { title: '数量', dataIndex: 'quantity', key: 'quantity', width: 60 },
    { title: '购买日期', dataIndex: 'purchase_date', key: 'purchase_date', width: 110, render: v => v || '-' },
    { title: '购买价格', dataIndex: 'purchase_price', key: 'purchase_price', width: 100, render: v => `¥${Number(v).toFixed(2)}` },
    {
      title: '状况', dataIndex: 'condition', key: 'condition', width: 80,
      render: (v) => <Tag color={conditionMap[v]?.color}>{conditionMap[v]?.text || v}</Tag>
    },
    { title: '备注', dataIndex: 'notes', key: 'notes', ellipsis: true },
    {
      title: '操作', key: 'action', width: 160,
      render: (_, record) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(record)}>编辑</Button>
          <Popconfirm title="确定删除该物品？" onConfirm={() => handleDelete(record.id)} okText="确定" cancelText="取消">
            <Button size="small" danger icon={<DeleteOutlined />}>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>家具物品管理</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>新增物品</Button>
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col>
          <Select
            placeholder="筛选房间"
            value={filters.room_id}
            onChange={(v) => setFilters(f => ({ ...f, room_id: v }))}
            allowClear
            style={{ width: 150 }}
            options={rooms.map(r => ({ value: r.id, label: r.name }))}
          />
        </Col>
        <Col>
          <Select
            placeholder="筛选分类"
            value={filters.category}
            onChange={(v) => setFilters(f => ({ ...f, category: v }))}
            allowClear
            style={{ width: 120 }}
            options={categoryOptions}
          />
        </Col>
      </Row>

      {loading ? <Spin /> : (
        <Table columns={columns} dataSource={items} rowKey="id" size="middle" pagination={false} />
      )}

      <Modal
        title={editing ? '编辑物品' : '新增物品'}
        open={modalOpen}
        onOk={handleSave}
        onCancel={() => setModalOpen(false)}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item name="room_id" label="所属房间" rules={[{ required: true, message: '请选择房间' }]}>
            <Select
              options={rooms.map(r => ({ value: r.id, label: r.name }))}
              placeholder="选择房间"
            />
          </Form.Item>
          <Form.Item name="name" label="物品名称" rules={[{ required: true, message: '请输入物品名称' }]}>
            <Input placeholder="如 双人床" />
          </Form.Item>
          <Form.Item name="category" label="分类" rules={[{ required: true, message: '请选择分类' }]}>
            <Select options={categoryOptions} />
          </Form.Item>
          <Form.Item name="quantity" label="数量">
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="purchase_price" label="购买价格(元)">
            <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="purchase_date" label="购买日期">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="condition" label="状况">
            <Select options={[
              { value: 'new', label: '全新' },
              { value: 'good', label: '良好' },
              { value: 'fair', label: '一般' },
              { value: 'damaged', label: '损坏' },
            ]} />
          </Form.Item>
          <Form.Item name="notes" label="备注">
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
