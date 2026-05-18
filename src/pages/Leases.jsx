import { useState, useEffect } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, DatePicker, Select, Tag, Space, Typography, message, Spin, Popconfirm } from 'antd';
import { PlusOutlined, LogoutOutlined } from '@ant-design/icons';
import { api } from '../api';
import dayjs from 'dayjs';

const { Title } = Typography;

export default function Leases() {
  const [leases, setLeases] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutId, setCheckoutId] = useState(null);
  const [form] = Form.useForm();
  const [checkoutForm] = Form.useForm();

  const fetchData = () => {
    setLoading(true);
    Promise.all([api.getLeases(), api.getRooms(), api.getTenants()])
      .then(([l, r, t]) => { setLeases(l); setRooms(r.filter(x => x.status === 'vacant')); setTenants(t); })
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchData(); }, []);

  const handleCheckin = async () => {
    const values = await form.validateFields();
    try {
      await api.createLease({
        ...values,
        start_date: values.start_date.format('YYYY-MM-DD'),
      });
      message.success('入住登记成功');
      setModalOpen(false);
      fetchData();
    } catch (e) {
      message.error(e.message);
    }
  };

  const handleCheckout = async () => {
    const values = await checkoutForm.validateFields();
    try {
      await api.checkoutLease(checkoutId, { end_date: values.end_date.format('YYYY-MM-DD') });
      message.success('退租完成');
      setCheckoutOpen(false);
      fetchData();
    } catch (e) {
      message.error(e.message);
    }
  };

  const columns = [
    { title: '房间', dataIndex: 'room_name', key: 'room_name', width: 100 },
    { title: '租客', dataIndex: 'tenant_name', key: 'tenant_name', width: 100 },
    { title: '入住日期', dataIndex: 'start_date', key: 'start_date', width: 110 },
    { title: '退租日期', dataIndex: 'end_date', key: 'end_date', width: 110,
      render: (v) => v || <Tag color="green">在住</Tag>
    },
    { title: '月租金', dataIndex: 'monthly_rent', key: 'monthly_rent', width: 100, render: v => `¥${Number(v).toFixed(2)}` },
    { title: '押金', dataIndex: 'deposit', key: 'deposit', width: 100, render: v => `¥${Number(v).toFixed(2)}` },
    { title: '备注', dataIndex: 'notes', key: 'notes', ellipsis: true },
    {
      title: '操作', key: 'action', width: 100,
      render: (_, record) => (
        !record.end_date ? (
          <Button size="small" icon={<LogoutOutlined />} onClick={() => { setCheckoutId(record.id); checkoutForm.resetFields(); setCheckoutOpen(true); }}>
            退租
          </Button>
        ) : <Tag>已退租</Tag>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>租约管理</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => { form.resetFields(); setModalOpen(true); }}>
          入住登记
        </Button>
      </div>
      {loading ? <Spin /> : (
        <Table columns={columns} dataSource={leases} rowKey="id" size="middle" pagination={false} />
      )}

      <Modal
        title="入住登记"
        open={modalOpen}
        onOk={handleCheckin}
        onCancel={() => setModalOpen(false)}
        okText="确认入住"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item name="room_id" label="房间" rules={[{ required: true, message: '请选择房间' }]}>
            <Select
              showSearch
              optionFilterProp="label"
              options={rooms.map(r => ({ value: r.id, label: `${r.name} (${r.floor})` }))}
              placeholder="选择空闲房间"
            />
          </Form.Item>
          <Form.Item name="tenant_id" label="租客" rules={[{ required: true, message: '请选择租客' }]}>
            <Select
              showSearch
              optionFilterProp="label"
              options={tenants.map(t => ({ value: t.id, label: `${t.name} (${t.phone})` }))}
              placeholder="选择租客"
            />
          </Form.Item>
          <Form.Item name="start_date" label="入住日期" rules={[{ required: true, message: '请选择入住日期' }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="monthly_rent" label="月租金(元)" rules={[{ required: true, message: '请输入月租金' }]}>
            <InputNumber min={0} step={100} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="deposit" label="押金(元)">
            <InputNumber min={0} step={100} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="notes" label="备注">
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="退租登记"
        open={checkoutOpen}
        onOk={handleCheckout}
        onCancel={() => setCheckoutOpen(false)}
        okText="确认退租"
        cancelText="取消"
      >
        <Form form={checkoutForm} layout="vertical">
          <Form.Item name="end_date" label="退租日期" rules={[{ required: true, message: '请选择退租日期' }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
