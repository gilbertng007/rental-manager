import { useState, useEffect } from 'react';
import { Table, Button, Modal, Form, Input, Tag, Space, Popconfirm, Typography, message, Spin } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { api } from '../api';

const { Title } = Typography;

export default function Tenants() {
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form] = Form.useForm();

  const fetch = () => {
    setLoading(true);
    api.getTenants().then(setTenants).finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, []);

  const handleSave = async () => {
    const values = await form.validateFields();
    try {
      if (editing) {
        await api.updateTenant(editing.id, values);
        message.success('租客信息已更新');
      } else {
        await api.createTenant(values);
        message.success('租客已创建');
      }
      setModalOpen(false);
      fetch();
    } catch (e) {
      message.error(e.message);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.deleteTenant(id);
      message.success('租客已删除');
      fetch();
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
    { title: '姓名', dataIndex: 'name', key: 'name', width: 100 },
    { title: '电话', dataIndex: 'phone', key: 'phone', width: 130 },
    { title: '身份证号', dataIndex: 'id_card', key: 'id_card', width: 180 },
    { title: '入住房间', dataIndex: 'room_name', key: 'room_name', width: 100,
      render: (v) => v ? <Tag color="blue">{v}</Tag> : <Tag>未入住</Tag>
    },
    { title: '紧急联系人', dataIndex: 'emergency_contact', key: 'emergency_contact', width: 100 },
    { title: '紧急电话', dataIndex: 'emergency_phone', key: 'emergency_phone', width: 130 },
    { title: '备注', dataIndex: 'notes', key: 'notes', ellipsis: true },
    {
      title: '操作', key: 'action', width: 160,
      render: (_, record) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(record)}>编辑</Button>
          <Popconfirm title="确定删除该租客？" onConfirm={() => handleDelete(record.id)} okText="确定" cancelText="取消">
            <Button size="small" danger icon={<DeleteOutlined />}>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>租客管理</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>新增租客</Button>
      </div>
      {loading ? <Spin /> : (
        <Table columns={columns} dataSource={tenants} rowKey="id" size="middle" pagination={false} />
      )}
      <Modal
        title={editing ? '编辑租客' : '新增租客'}
        open={modalOpen}
        onOk={handleSave}
        onCancel={() => setModalOpen(false)}
        okText="保存"
        cancelText="取消"
        destroyOnClose
        width={520}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="姓名" rules={[{ required: true, message: '请输入姓名' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="phone" label="电话">
            <Input placeholder="手机号码" />
          </Form.Item>
          <Form.Item name="id_card" label="身份证号">
            <Input placeholder="身份证号码" />
          </Form.Item>
          <Form.Item name="emergency_contact" label="紧急联系人">
            <Input placeholder="紧急联系人姓名" />
          </Form.Item>
          <Form.Item name="emergency_phone" label="紧急联系电话">
            <Input placeholder="紧急联系人电话" />
          </Form.Item>
          <Form.Item name="notes" label="备注">
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
