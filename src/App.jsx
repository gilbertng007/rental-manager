import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Rooms from './pages/Rooms';
import Tenants from './pages/Tenants';
import Leases from './pages/Leases';
import RentRecords from './pages/RentRecords';
import UtilityRecords from './pages/UtilityRecords';
import Furniture from './pages/Furniture';

export default function App() {
  return (
    <ConfigProvider locale={zhCN}>
      <HashRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/rooms" element={<Rooms />} />
            <Route path="/tenants" element={<Tenants />} />
            <Route path="/leases" element={<Leases />} />
            <Route path="/rent" element={<RentRecords />} />
            <Route path="/utility" element={<UtilityRecords />} />
            <Route path="/furniture" element={<Furniture />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </HashRouter>
    </ConfigProvider>
  );
}
