import { useState, useEffect } from 'react';
import { Row, Col, Table, Typography, Card, Tag, Spin, Empty, Button, message } from 'antd';
import { HomeOutlined, TeamOutlined, DollarOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { api } from '../api';
import StatCard from '../components/StatCard';

const { Title } = Typography;

const MAX_RETRIES = 3;
const RETRY_BASE_DELAY = 2000;

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  const loadStats = () => {
    setLoading(true);
    setError(null);
    api.getStats()
      .then(setStats)
      .catch((err) => {
        setError(err.message || '未知错误');
        message.error('首页数据加载失败: ' + (err.message || '未知错误'));
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadStats();
  }, []);

  const handleRetry = () => {
    const next = retryCount + 1;
    setRetryCount(next);
    const delay = RETRY_BASE_DELAY * Math.pow(2, Math.min(next - 1, 2));
    setTimeout(loadStats, delay);
  };

  if (loading) return <Spin size="large" style={{ display: 'block', marginTop: 100 }}><div style={{ textAlign: 'center', marginTop: 16, color: '#999' }}>正在加载数据...</div></Spin>;
  if (!stats) return (
    <Empty description={error || "加载失败"}>
      <Button type="primary" onClick={handleRetry} disabled={retryCount >= MAX_RETRIES}>
        {retryCount >= MAX_RETRIES ? '请检查网络后刷新页面' : '重试'}
      </Button>
    </Empty>
  );

  const { room, rent, utility } = stats;

  const columns = [
    { title: '房间', dataIndex: 'room_name', key: 'room_name', width: 100 },
    { title: '租客', dataIndex: 'tenant_name', key: 'tenant_name', width: 100 },
    { title: '应收租金', dataIndex: 'rent_amount', key: 'rent_amount', render: v => `¥${Number(v).toFixed(2)}` },
    { title: '已收租金', dataIndex: 'rent_paid', key: 'rent_paid', render: v => `¥${Number(v).toFixed(2)}` },
    {
      title: '状态', dataIndex: 'status', key: 'status',
      render: (s) => {
        const map = { unpaid: { color: 'red', text: '未缴' }, partial: { color: 'orange', text: '部分缴纳' }, paid: { color: 'green', text: '已缴' } };
        return <Tag color={map[s]?.color}>{map[s]?.text || s}</Tag>;
      }
    },
  ];

  return (
    <div>
      <Title level={4} style={{ marginBottom: 16 }}>概览</Title>
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={6}>
          <StatCard title="房间总数" value={room.total} prefix={<HomeOutlined />} suffix={`间`} color="#1677ff" />
        </Col>
        <Col xs={12} sm={6}>
          <StatCard title="已出租" value={room.occupied} prefix={<TeamOutlined />} suffix={`间`} color="#52c41a" />
        </Col>
        <Col xs={12} sm={6}>
          <StatCard title="本月应收" value={Number(rent.total_due)} prefix={<DollarOutlined />} suffix={`元`} precision={2} color="#faad14" />
        </Col>
        <Col xs={12} sm={6}>
          <StatCard title="本月已收" value={Number(rent.total_paid)} prefix={<DollarOutlined />} suffix={`元`} precision={2} color="#52c41a" />
        </Col>
        <Col xs={12} sm={6}>
          <StatCard title="本月待缴租金" value={rent.unpaid_count} prefix={<DollarOutlined />} suffix={`笔`} color="#ff4d4f" />
        </Col>
        <Col xs={12} sm={6}>
          <StatCard title="本月水电费" value={Number(utility.total_amount)} prefix={<ThunderboltOutlined />} suffix={`元`} precision={2} color="#1677ff" />
        </Col>
      </Row>

      <Card title="本月待收租金" style={{ marginTop: 24 }}>
        {rent.pending && rent.pending.length > 0 ? (
          <Table columns={columns} dataSource={rent.pending} rowKey="id" pagination={false} size="small" />
        ) : (
          <Empty description="本月无待收租金" />
        )}
      </Card>
    </div>
  );
}
