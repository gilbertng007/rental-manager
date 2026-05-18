import { useState, useEffect } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, Select, Tag, Space, Popconfirm, Typography, message, Spin } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { api } from '../api';

const { Title } = Typography;

const statusMap = {
  vacant: { color: 'green', text: '空闲' },
  occupied: { color: 'blue', text: '已出租' },
  maintenance: { color: 'orange', text: '维护中' },
};

export default function Rooms() {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form] = Form.useForm();

  const fetchRooms = () => {
    setLoading(true);
    api.getRooms().then(setRooms).finally(() => setLoading(false));
  };

  useEffect(() => { fetchRooms(); }, []);

  const handleSave = async () => {
    const values = await form.validateFields();
    try {
      if (editing) {
        await api.updateRoom(editing.id, values);
        message.success('房间已更新');
      } else {
        await api.createRoom(values);
        message.success('房间已创建');
      }
      setModalOpen(false);
      fetchRooms();
    } catch (e) {
      message.error(e.message);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.deleteRoom(id);
      message.success('房间已删除');
      fetchRooms();
    } catch (e) {
      message.error(e.message);
    }
  };

  const openAdd = () => {
    setEditing(null);
    form.resetFields();
    setModalOpen(true);
  };

  const openEdit = (record) => {
    setEditing(record);
    form.setFieldsValue(record);
    setModalOpen(true);
  };

  const columns = [
    { title: '房间号', dataIndex: 'name', key: 'name', width: 100 },
    { title: '楼层', dataIndex: 'floor', key: 'floor', width: 80 },
    { title: '面积(m²)', dataIndex: 'area', key: 'area', width: 100, render: v => Number(v).toFixed(2) },
    {
      title: '状态', dataIndex: 'status', key: 'status', width: 100,
      render: (s) => <Tag color={statusMap[s]?.color}>{statusMap[s]?.text || s}</Tag>
    },
    { title: '当前租客', dataIndex: 'tenant_name', key: 'tenant_name', width: 120, render: v => v || '-' },
    { title: '备注', dataIndex: 'description', key: 'description', ellipsis: true },
    {
      title: '操作', key: 'action', width: 160,
      render: (_, record) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(record)}>编辑</Button>
          <Popconfirm title="确定删除该房间？" onConfirm={() => handleDelete(record.id)} okText="确定" cancelText="取消">
            <Button size="small" danger icon={<DeleteOutlined />}>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>房间管理</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>新增房间</Button>
      </div>
      {loading ? <Spin /> : (
        <Table columns={columns} dataSource={rooms} rowKey="id" size="middle" pagination={false} />
      )}
      <Modal
        title={editing ? '编辑房间' : '新增房间'}
        open={modalOpen}
        onOk={handleSave}
        onCancel={() => setModalOpen(false)}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="房间号/名称" rules={[{ required: true, message: '请输入房间号' }]}>
            <Input placeholder="如 101" />
          </Form.Item>
          <Form.Item name="floor" label="楼层">
            <Input placeholder="如 1楼" />
          </Form.Item>
          <Form.Item name="area" label="面积(m²)">
            <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="status" label="状态" initialValue="vacant">
            <Select options={[
              { value: 'vacant', label: '空闲' },
              { value: 'occupied', label: '已出租' },
              { value: 'maintenance', label: '维护中' },
            ]} />
          </Form.Item>
          <Form.Item name="description" label="备注">
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
