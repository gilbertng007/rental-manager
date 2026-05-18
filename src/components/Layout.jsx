import { useNavigate, useLocation } from 'react-router-dom';
import { Layout as AntLayout, Menu } from 'antd';
import {
  DashboardOutlined,
  HomeOutlined,
  TeamOutlined,
  FileTextOutlined,
  DollarOutlined,
  ThunderboltOutlined,
  AppstoreOutlined,
} from '@ant-design/icons';

const { Sider, Content } = AntLayout;

const menuItems = [
  { key: '/', icon: <DashboardOutlined />, label: '首页仪表盘' },
  { key: '/rooms', icon: <HomeOutlined />, label: '房间管理' },
  { key: '/tenants', icon: <TeamOutlined />, label: '租客管理' },
  { key: '/leases', icon: <FileTextOutlined />, label: '租约管理' },
  { key: '/rent', icon: <DollarOutlined />, label: '租金记录' },
  { key: '/utility', icon: <ThunderboltOutlined />, label: '水电费记录' },
  { key: '/furniture', icon: <AppstoreOutlined />, label: '家具物品' },
];

export default function Layout({ children }) {
  const navigate = useNavigate();
  const location = useLocation();

  const selectedKey = '/' + (location.pathname.split('/')[1] || '');

  return (
    <AntLayout style={{ minHeight: '100vh' }}>
      <Sider
        breakpoint="lg"
        collapsedWidth="64"
        style={{ background: '#001529' }}
      >
        <div style={{
          height: 48, margin: 16, display: 'flex', alignItems: 'center',
          justifyContent: 'center', color: '#fff', fontSize: 18, fontWeight: 600,
          whiteSpace: 'nowrap'
        }}>
          收租管理系统
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selectedKey === '/' ? '/' : selectedKey]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <AntLayout>
        <Content style={{ margin: 24, padding: 24, background: '#fff', borderRadius: 8, overflow: 'auto' }}>
          {children}
        </Content>
      </AntLayout>
    </AntLayout>
  );
}
