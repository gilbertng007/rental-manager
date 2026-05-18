import { useState, useEffect } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, Select, Tag, Space, Typography, message, Spin, Row, Col } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, DollarOutlined } from '@ant-design/icons';
import { api } from '../api';
import dayjs from 'dayjs';

const { Title } = Typography;
const now = dayjs();

export default function UtilityRecords() {
  const [records, setRecords] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [activeLeases, setActiveLeases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form] = Form.useForm();

  const [filters, setFilters] = useState({
    year: now.year(),
    month: now.month(),
  });

  const fetchData = () => {
    setLoading(true);
    const params = {};
    if (filters.year) params.year = filters.year;
    if (filters.month) params.month = filters.month;
    if (filters.room_id) params.room_id = filters.room_id;

    Promise.all([
      api.getUtilityRecords(params),
      api.getRooms(),
      api.getActiveLeases(),
    ]).then(([recs, rooms, leases]) => {
      setRecords(recs);
      setRooms(rooms);
      setActiveLeases(leases);
    }).finally(() => setLoading(false));
  };

  useEffect(() => { fetchData(); }, [filters]);

  const handleSave = async () => {
    const values = await form.validateFields();
    try {
      if (editing) {
        await api.updateUtilityRecord(editing.id, values);
        message.success('水电费记录已更新');
      } else {
        await api.createUtilityRecord({ ...values, year: filters.year, month: filters.month });
        message.success('水电费记录已创建');
      }
      setModalOpen(false);
      fetchData();
    } catch (e) {
      message.error(e.message);
    }
  };

  const handlePay = async (id) => {
    try {
      await api.payUtility(id, { paid_date: dayjs().format('YYYY-MM-DD') });
      message.success('已标记为已缴费');
      fetchData();
    } catch (e) {
      message.error(e.message);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.deleteUtilityRecord(id);
      message.success('记录已删除');
      fetchData();
    } catch (e) {
      message.error(e.message);
    }
  };

  const openAdd = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ water_rate: 0, electricity_rate: 0 });
    setModalOpen(true);
  };

  const openEdit = (record) => {
    setEditing(record);
    form.setFieldsValue(record);
    setModalOpen(true);
  };

  const onLeaseChange = async (leaseId) => {
    const lease = activeLeases.find(l => l.id === leaseId);
    if (lease) {
      form.setFieldsValue({ room_id: lease.room_id });
    }
    if (filters.year && filters.month) {
      try {
        const prev = await api.getPrevReading({ lease_id: leaseId, year: filters.year, month: filters.month });
        if (prev) {
          form.setFieldsValue({
            water_reading_prev: prev.water_reading_curr || 0,
            electricity_reading_prev: prev.electricity_reading_curr || 0,
          });
        }
      } catch (e) { /* ignore */ }
    }
  };

  const columns = [
    { title: '房间', dataIndex: 'room_name', key: 'room_name', width: 80 },
    { title: '租客', dataIndex: 'tenant_name', key: 'tenant_name', width: 80 },
    { title: '年份', dataIndex: 'year', key: 'year', width: 65 },
    { title: '月份', dataIndex: 'month', key: 'month', width: 55, render: v => `${v}月` },
    { title: '水用量', key: 'water', width: 90,
      render: (_, r) => `${r.water_usage} (¥${Number(r.water_amount).toFixed(2)})`
    },
    { title: '电用量', key: 'elec', width: 90,
      render: (_, r) => `${r.electricity_usage} (¥${Number(r.electricity_amount).toFixed(2)})`
    },
    { title: '合计', dataIndex: 'total_amount', key: 'total_amount', width: 90,
      render: v => <strong>¥{Number(v).toFixed(2)}</strong>
    },
    { title: '状态', dataIndex: 'is_paid', key: 'is_paid', width: 80,
      render: (v) => v ? <Tag color="green">已缴</Tag> : <Tag color="red">未缴</Tag>
    },
    {
      title: '操作', key: 'action', width: 180,
      render: (_, record) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(record)}>编辑</Button>
          {!record.is_paid && (
            <Button size="small" type="primary" icon={<DollarOutlined />} onClick={() => handlePay(record.id)}>缴费</Button>
          )}
          <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleDelete(record.id)}>删除</Button>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>水电费记录</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>新增记录</Button>
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col>
          <Select placeholder="年份" value={filters.year} onChange={(v) => setFilters(f => ({ ...f, year: v }))} allowClear style={{ width: 100 }}
            options={Array.from({ length: 10 }, (_, i) => ({ value: now.year() - 5 + i, label: `${now.year() - 5 + i}年` }))}
          />
        </Col>
        <Col>
          <Select placeholder="月份" value={filters.month} onChange={(v) => setFilters(f => ({ ...f, month: v }))} allowClear style={{ width: 100 }}
            options={Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `${i + 1}月` }))}
          />
        </Col>
        <Col>
          <Select placeholder="房间" value={filters.room_id} onChange={(v) => setFilters(f => ({ ...f, room_id: v }))} allowClear style={{ width: 150 }}
            options={rooms.map(r => ({ value: r.id, label: r.name }))}
          />
        </Col>
      </Row>

      {loading ? <Spin /> : (
        <Table columns={columns} dataSource={records} rowKey="id" size="middle" pagination={false} />
      )}

      <Modal
        title={editing ? '编辑水电费记录' : '新增水电费记录'}
        open={modalOpen}
        onOk={handleSave}
        onCancel={() => setModalOpen(false)}
        okText="保存"
        cancelText="取消"
        width={560}
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item name="lease_id" label="租约" rules={[{ required: true, message: '请选择租约' }]}>
            <Select
              showSearch
              optionFilterProp="label"
              options={activeLeases.map(l => ({ value: l.id, label: `${l.room_name} - ${l.tenant_name}` }))}
              placeholder="选择活跃租约"
              onChange={onLeaseChange}
              disabled={!!editing}
            />
          </Form.Item>
          <Form.Item name="room_id" hidden><Input /></Form.Item>

          <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>水费</Typography.Text>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="water_reading_prev" label="上期读数" rules={[{ required: true, message: '必填' }]}>
                <InputNumber min={0} step={0.1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="water_reading_curr" label="本期读数" rules={[{ required: true, message: '必填' }]}>
                <InputNumber min={0} step={0.1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="water_rate" label="单价(元/吨)" rules={[{ required: true, message: '必填' }]}>
                <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Typography.Text strong style={{ display: 'block', marginBottom: 8, marginTop: 8 }}>电费</Typography.Text>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="electricity_reading_prev" label="上期读数" rules={[{ required: true, message: '必填' }]}>
                <InputNumber min={0} step={0.1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="electricity_reading_curr" label="本期读数" rules={[{ required: true, message: '必填' }]}>
                <InputNumber min={0} step={0.1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="electricity_rate" label="单价(元/度)" rules={[{ required: true, message: '必填' }]}>
                <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="notes" label="备注">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
