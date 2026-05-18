import { useState, useEffect } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, DatePicker, Select, Tag, Space, Typography, message, Spin, Row, Col } from 'antd';
import { PlusOutlined, DollarOutlined, UngroupOutlined } from '@ant-design/icons';
import { api } from '../api';
import dayjs from 'dayjs';

const { Title } = Typography;

const now = dayjs();

export default function RentRecords() {
  const [records, setRecords] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [activeLeases, setActiveLeases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payRecord, setPayRecord] = useState(null);
  const [payForm] = Form.useForm();
  const [addForm] = Form.useForm();
  const [addModalOpen, setAddModalOpen] = useState(false);

  const [filters, setFilters] = useState({
    year: now.year(),
    month: now.month(),
  });

  const fetchRecords = () => {
    setLoading(true);
    const params = {};
    if (filters.year) params.year = filters.year;
    if (filters.month) params.month = filters.month;
    if (filters.room_id) params.room_id = filters.room_id;
    if (filters.status) params.status = filters.status;

    Promise.all([
      api.getRentRecords(params),
      api.getRooms(),
      api.getActiveLeases(),
    ]).then(([recs, rooms, leases]) => {
      setRecords(recs);
      setRooms(rooms);
      setActiveLeases(leases);
    }).finally(() => setLoading(false));
  };

  useEffect(() => { fetchRecords(); }, [filters]);

  const handleBatchCreate = async () => {
    try {
      const result = await api.batchCreateRent({ year: filters.year, month: filters.month });
      message.success(result.message);
      fetchRecords();
    } catch (e) {
      message.error(e.message);
    }
  };

  const handlePay = async () => {
    const values = await payForm.validateFields();
    try {
      await api.payRent(payRecord.id, {
        rent_paid: values.rent_paid,
        paid_date: values.paid_date ? values.paid_date.format('YYYY-MM-DD') : null,
      });
      message.success('收款记录已更新');
      setPayModalOpen(false);
      fetchRecords();
    } catch (e) {
      message.error(e.message);
    }
  };

  const handleAdd = async () => {
    const values = await addForm.validateFields();
    try {
      await api.createRentRecord({
        ...values,
        rent_amount: values.rent_amount,
        year: filters.year,
        month: filters.month,
      });
      message.success('租金记录已创建');
      setAddModalOpen(false);
      fetchRecords();
    } catch (e) {
      message.error(e.message);
    }
  };

  const openPay = (record) => {
    setPayRecord(record);
    payForm.setFieldsValue({ rent_paid: record.rent_amount, paid_date: dayjs() });
    setPayModalOpen(true);
  };

  const statusTag = (s) => {
    const map = {
      unpaid: { color: 'red', text: '未缴' },
      partial: { color: 'orange', text: '部分缴纳' },
      paid: { color: 'green', text: '已缴' },
    };
    return <Tag color={map[s]?.color}>{map[s]?.text || s}</Tag>;
  };

  const columns = [
    { title: '房间', dataIndex: 'room_name', key: 'room_name', width: 80 },
    { title: '租客', dataIndex: 'tenant_name', key: 'tenant_name', width: 80 },
    { title: '年份', dataIndex: 'year', key: 'year', width: 70 },
    { title: '月份', dataIndex: 'month', key: 'month', width: 60, render: v => `${v}月` },
    { title: '应收', dataIndex: 'rent_amount', key: 'rent_amount', width: 100, render: v => `¥${Number(v).toFixed(2)}` },
    { title: '已收', dataIndex: 'rent_paid', key: 'rent_paid', width: 100, render: v => `¥${Number(v).toFixed(2)}` },
    { title: '收款日期', dataIndex: 'paid_date', key: 'paid_date', width: 110, render: v => v || '-' },
    { title: '状态', dataIndex: 'status', key: 'status', width: 100, render: statusTag },
    { title: '备注', dataIndex: 'notes', key: 'notes', ellipsis: true },
    {
      title: '操作', key: 'action', width: 80,
      render: (_, record) => (
        record.status !== 'paid' ? (
          <Button size="small" type="primary" icon={<DollarOutlined />} onClick={() => openPay(record)}>
            收款
          </Button>
        ) : null
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>租金记录</Title>
        <Space>
          <Button icon={<UngroupOutlined />} onClick={handleBatchCreate}>
            批量生成{filters.year}年{filters.month}月租金
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => { addForm.resetFields(); addForm.setFieldsValue({ rent_amount: 0 }); setAddModalOpen(true); }}>
            新增记录
          </Button>
        </Space>
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col>
          <Select
            placeholder="年份"
            value={filters.year}
            onChange={(v) => setFilters(f => ({ ...f, year: v }))}
            allowClear
            style={{ width: 100 }}
            options={Array.from({ length: 10 }, (_, i) => {
              const y = now.year() - 5 + i;
              return { value: y, label: `${y}年` };
            })}
          />
        </Col>
        <Col>
          <Select
            placeholder="月份"
            value={filters.month}
            onChange={(v) => setFilters(f => ({ ...f, month: v }))}
            allowClear
            style={{ width: 100 }}
            options={Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `${i + 1}月` }))}
          />
        </Col>
        <Col>
          <Select
            placeholder="房间"
            value={filters.room_id}
            onChange={(v) => setFilters(f => ({ ...f, room_id: v }))}
            allowClear
            style={{ width: 150 }}
            options={rooms.map(r => ({ value: r.id, label: r.name }))}
          />
        </Col>
        <Col>
          <Select
            placeholder="状态"
            value={filters.status}
            onChange={(v) => setFilters(f => ({ ...f, status: v }))}
            allowClear
            style={{ width: 120 }}
            options={[
              { value: 'unpaid', label: '未缴' },
              { value: 'partial', label: '部分缴纳' },
              { value: 'paid', label: '已缴' },
            ]}
          />
        </Col>
      </Row>

      {loading ? <Spin /> : (
        <Table columns={columns} dataSource={records} rowKey="id" size="middle" pagination={false} />
      )}

      <Modal
        title="收款"
        open={payModalOpen}
        onOk={handlePay}
        onCancel={() => setPayModalOpen(false)}
        okText="确认收款"
        cancelText="取消"
      >
        <Form form={payForm} layout="vertical">
          <p>房间：<strong>{payRecord?.room_name}</strong> | 租客：<strong>{payRecord?.tenant_name}</strong></p>
          <p>应收金额：<strong>¥{Number(payRecord?.rent_amount || 0).toFixed(2)}</strong></p>
          <Form.Item name="rent_paid" label="实收金额(元)" rules={[{ required: true, message: '请输入实收金额' }]}>
            <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="paid_date" label="收款日期">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="新增租金记录"
        open={addModalOpen}
        onOk={handleAdd}
        onCancel={() => setAddModalOpen(false)}
        okText="创建"
        cancelText="取消"
      >
        <Form form={addForm} layout="vertical">
          <Form.Item name="lease_id" label="租约" rules={[{ required: true, message: '请选择租约' }]}>
            <Select
              showSearch
              optionFilterProp="label"
              options={activeLeases.map(l => ({ value: l.id, label: `${l.room_name} - ${l.tenant_name}` }))}
              placeholder="选择活跃租约"
              onChange={(val) => {
                const lease = activeLeases.find(l => l.id === val);
                if (lease) {
                  addForm.setFieldsValue({ room_id: lease.room_id, tenant_id: lease.tenant_id, rent_amount: lease.monthly_rent });
                }
              }}
            />
          </Form.Item>
          <Form.Item name="room_id" hidden><Input /></Form.Item>
          <Form.Item name="tenant_id" hidden><Input /></Form.Item>
          <Form.Item name="rent_amount" label="应收租金(元)" rules={[{ required: true, message: '请输入应收租金' }]}>
            <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="notes" label="备注">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
