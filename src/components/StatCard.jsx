import { Card, Statistic } from 'antd';

export default function StatCard({ title, value, prefix, suffix, precision, color }) {
  return (
    <Card>
      <Statistic
        title={title}
        value={value}
        precision={precision}
        prefix={prefix}
        suffix={suffix}
        valueStyle={{ color }}
      />
    </Card>
  );
}
