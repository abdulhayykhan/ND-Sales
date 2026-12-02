import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  Banknote,
  Calendar,
  CreditCard,
  History,
  Laptop,
  Percent,
  Receipt,
  ShoppingBag,
  Smartphone,
  Tablet,
  TrendingUp,
  UserCheck,
  Wallet,
  Wrench,
} from 'lucide-react';
import { DatePreset, formatDateTime, formatPKR, formatShortDate } from '../../lib/format';
import { AuditLogEntry, DeviceRecord, OutflowEntry, SaleEntry } from '../../types';

interface AdminAnalyticsProps {
  sales: SaleEntry[];
  outflows?: OutflowEntry[];
  devices: DeviceRecord[];
  auditLogs: AuditLogEntry[];
  loading: boolean;
  datePreset: DatePreset;
  customStart: string;
  customEnd: string;
  onDatePresetChange: (preset: DatePreset) => void;
  onCustomDateChange: (start: string, end: string) => void;
  onOpenActivity: () => void;
}

const CHART_COLORS = [
  '#f7a928',
  '#38bdf8',
  '#34d399',
  '#a78bfa',
  '#fb7185',
  '#fbbf24',
  '#2dd4bf',
  '#94a3b8',
];

const DATE_PRESETS: { value: DatePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
  { value: 'thisMonth', label: 'This Month' },
  { value: 'custom', label: 'Custom' },
];

export const AdminAnalytics: React.FC<AdminAnalyticsProps> = ({
  sales,
  outflows = [],
  devices,
  auditLogs,
  loading,
  datePreset,
  customStart,
  customEnd,
  onDatePresetChange,
  onCustomDateChange,
  onOpenActivity,
}) => {
  const kpis = useMemo(() => {
    let totalSales = 0;
    let cashRevenue = 0;
    let onlineRevenue = 0;
    let totalDiscount = 0;
    let totalQty = 0;

    for (const s of sales) {
      totalSales += s.finalPrice;
      totalDiscount += s.discountAmount;
      totalQty += s.qty;
      if (s.paymentMode === 'cash') cashRevenue += s.finalPrice;
      else onlineRevenue += s.finalPrice;
    }

    let totalExpenses = 0;
    let expenseCount = 0;
    let totalPurchases = 0;
    let purchaseCount = 0;
    let totalMaintenance = 0;
    let maintenanceCount = 0;
    let totalWages = 0;
    let wageCount = 0;

    for (const o of outflows) {
      if (o.type === 'expense') {
        totalExpenses += o.amount;
        expenseCount++;
      } else if (o.type === 'purchase') {
        totalPurchases += o.amount;
        purchaseCount++;
      } else if (o.type === 'maintenance') {
        totalMaintenance += o.amount;
        maintenanceCount++;
      } else if (o.type === 'wage') {
        totalWages += o.amount;
        wageCount++;
      }
    }

    const totalOutflows =
      totalExpenses + totalPurchases + totalMaintenance + totalWages;
    const totalRevenue = totalSales - totalOutflows;
    const netMarginPct =
      totalSales > 0 ? Math.round((totalRevenue / totalSales) * 100) : 0;
    const avgOrder = sales.length > 0 ? Math.round(totalSales / sales.length) : 0;
    const activeDevices = devices.filter((d) => d.status === 'active').length;

    return {
      totalRevenue,
      totalSales,
      totalExpenses,
      expenseCount,
      totalPurchases,
      purchaseCount,
      totalMaintenance,
      maintenanceCount,
      totalWages,
      wageCount,
      totalOutflows,
      netMarginPct,
      cashRevenue,
      onlineRevenue,
      totalDiscount,
      totalOrders: sales.length,
      totalQty,
      avgOrder,
      activeDevices,
    };
  }, [sales, outflows, devices]);

  // Trend chart: hourly when Today/Yesterday, daily otherwise
  const trendData = useMemo(() => {
    const isSingleDay = datePreset === 'today' || datePreset === 'yesterday';
    if (isSingleDay) {
      const buckets = new Map<number, { label: string; cash: number; online: number; total: number }>();
      for (let h = 8; h <= 23; h++) {
        const ampm = h >= 12 ? 'PM' : 'AM';
        const hour12 = h % 12 === 0 ? 12 : h % 12;
        buckets.set(h, { label: `${hour12}${ampm}`, cash: 0, online: 0, total: 0 });
      }
      for (const s of sales) {
        const h = new Date(s.createdAt).getHours();
        const existing = buckets.get(h) || {
          label: `${h}:00`,
          cash: 0,
          online: 0,
          total: 0,
        };
        if (s.paymentMode === 'cash') existing.cash += s.finalPrice;
        else existing.online += s.finalPrice;
        existing.total += s.finalPrice;
        buckets.set(h, existing);
      }
      return Array.from(buckets.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([, v]) => v);
    }

    const dayMap = new Map<string, { ts: number; label: string; cash: number; online: number; total: number }>();
    for (const s of sales) {
      const d = new Date(s.createdAt);
      d.setHours(0, 0, 0, 0);
      const ts = d.getTime();
      const key = String(ts);
      const cur = dayMap.get(key) || {
        ts,
        label: formatShortDate(ts),
        cash: 0,
        online: 0,
        total: 0,
      };
      if (s.paymentMode === 'cash') cur.cash += s.finalPrice;
      else cur.online += s.finalPrice;
      cur.total += s.finalPrice;
      dayMap.set(key, cur);
    }
    return Array.from(dayMap.values()).sort((a, b) => a.ts - b.ts);
  }, [sales, datePreset]);

  // Category Donut Chart
  const categoryData = useMemo(() => {
    const map = new Map<string, { name: string; value: number; count: number }>();
    for (const s of sales) {
      const cat = s.category || 'Custom';
      const cur = map.get(cat) || { name: cat, value: 0, count: 0 };
      cur.value += s.finalPrice;
      cur.count += 1;
      map.set(cat, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.value - a.value);
  }, [sales]);

  // Top 8 Services by Revenue
  const topServicesData = useMemo(() => {
    const map = new Map<string, { name: string; revenue: number; count: number }>();
    for (const s of sales) {
      const cur = map.get(s.serviceName) || {
        name: s.serviceName,
        revenue: 0,
        count: 0,
      };
      cur.revenue += s.finalPrice;
      cur.count += 1;
      map.set(s.serviceName, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8)
      .map((item) => ({
        ...item,
        shortName:
          item.name.length > 22 ? `${item.name.slice(0, 20)}...` : item.name,
      }));
  }, [sales]);

  // Peak Hours Bar Chart
  const peakHoursData = useMemo(() => {
    const hours = new Map<number, { hour: string; orders: number; revenue: number }>();
    for (let h = 9; h <= 23; h++) {
      const ampm = h >= 12 ? 'p' : 'a';
      const hr = h % 12 === 0 ? 12 : h % 12;
      hours.set(h, { hour: `${hr}${ampm}`, orders: 0, revenue: 0 });
    }
    for (const s of sales) {
      const h = new Date(s.createdAt).getHours();
      const bucket = hours.get(h);
      if (bucket) {
        bucket.orders += 1;
        bucket.revenue += s.finalPrice;
      }
    }
    return Array.from(hours.values());
  }, [sales]);

  // Device-wise Breakdown (combining registered devices + any sales logged)
  const deviceStats = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        platform: string;
        deviceType: DeviceRecord['deviceType'];
        username: string;
        status: 'active' | 'revoked';
        lastActiveAt: number;
        revenue: number;
        entries: number;
      }
    >();

    for (const d of devices) {
      map.set(d.id, {
        id: d.id,
        name: d.name,
        platform: `${d.platform} · ${d.browser}`,
        deviceType: d.deviceType,
        username: d.username,
        status: d.status,
        lastActiveAt: d.lastActiveAt,
        revenue: 0,
        entries: 0,
      });
    }

    for (const s of sales) {
      const cur = map.get(s.deviceId) || {
        id: s.deviceId || 'unknown',
        name: s.deviceName || 'Unknown Device',
        platform: 'Device',
        deviceType: 'desktop' as const,
        username: s.username,
        status: 'active' as const,
        lastActiveAt: s.createdAt,
        revenue: 0,
        entries: 0,
      };
      cur.revenue += s.finalPrice;
      cur.entries += 1;
      if (s.createdAt > cur.lastActiveAt) cur.lastActiveAt = s.createdAt;
      map.set(cur.id, cur);
    }

    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [devices, sales]);

  const maxDeviceRevenue = Math.max(1, ...deviceStats.map((d) => d.revenue));

  return (
    <div className="space-y-5">
      {/* Date Range Header */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-gold" />
            <span className="text-xs font-semibold uppercase tracking-wider text-cream">
              Analytics Period
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {DATE_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => onDatePresetChange(p.value)}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  datePreset === p.value
                    ? 'bg-gold text-navy shadow-glow'
                    : 'bg-[#040d1a] text-dim hover:text-cream border border-white/10'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {datePreset === 'custom' && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] text-dim mb-1">From Date</label>
              <input
                type="date"
                value={customStart}
                onChange={(e) => onCustomDateChange(e.target.value, customEnd)}
                className="w-full bg-[#040d1a] border border-white/15 rounded-xl px-3 py-2 text-xs text-cream outline-none focus:border-gold"
              />
            </div>
            <div>
              <label className="block text-[11px] text-dim mb-1">To Date</label>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => onCustomDateChange(customStart, e.target.value)}
                className="w-full bg-[#040d1a] border border-white/15 rounded-xl px-3 py-2 text-xs text-cream outline-none focus:border-gold"
              />
            </div>
          </div>
        )}
      </div>

      {/* Audit Activity Alert Banner */}
      {auditLogs.length > 0 && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-xs">
            <History className="w-4 h-4 text-gold shrink-0" />
            <span className="text-cream">
              Is period mein{' '}
              <strong className="text-gold">
                {auditLogs.filter((l) => l.action === 'edit').length} edit(s)
              </strong>{' '}
              aur{' '}
              <strong className="text-red-300">
                {auditLogs.filter((l) => l.action === 'delete').length} delete(s)
              </strong>{' '}
              record hue hain.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenActivity}
            className="text-xs font-bold text-gold hover:underline shrink-0"
          >
            View Before/After Details →
          </button>
        </div>
      )}

      {/* Financial Summary KPIs: Net Revenue + Gross Sales + All 4 Outflows */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <div
          className={`glass-card rounded-2xl p-4 ${
            kpis.totalRevenue >= 0 ? 'border-emerald-500/30' : 'border-red-500/35'
          }`}
        >
          <div className="flex items-center justify-between text-dim text-xs mb-1.5">
            <span>Total Revenue</span>
            <Wallet
              className={`w-4 h-4 ${
                kpis.totalRevenue >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            />
          </div>
          <p
            className={`text-xl sm:text-2xl font-mono font-bold ${
              kpis.totalRevenue >= 0 ? 'text-emerald-300' : 'text-red-300'
            }`}
          >
            {loading ? '...' : formatPKR(kpis.totalRevenue)}
          </p>
          <p className="text-[11px] text-dim mt-1">
            Net after outflows ({kpis.netMarginPct}%)
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4 border-gold/25">
          <div className="flex items-center justify-between text-dim text-xs mb-1.5">
            <span>Total Sales</span>
            <TrendingUp className="w-4 h-4 text-gold" />
          </div>
          <p className="text-xl sm:text-2xl font-mono font-bold text-gold">
            {loading ? '...' : formatPKR(kpis.totalSales)}
          </p>
          <p className="text-[11px] text-dim mt-1">{kpis.totalOrders} entries</p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-dim text-xs mb-1.5">
            <span>Total Expenses</span>
            <Receipt className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-lg sm:text-xl font-mono font-bold text-rose-300">
            {loading ? '...' : formatPKR(kpis.totalExpenses)}
          </p>
          <p className="text-[11px] text-dim mt-1">{kpis.expenseCount} records</p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-dim text-xs mb-1.5">
            <span>Total Purchases</span>
            <ShoppingBag className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-lg sm:text-xl font-mono font-bold text-amber-300">
            {loading ? '...' : formatPKR(kpis.totalPurchases)}
          </p>
          <p className="text-[11px] text-dim mt-1">{kpis.purchaseCount} records</p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-dim text-xs mb-1.5">
            <span>Maintenance</span>
            <Wrench className="w-4 h-4 text-orange-400" />
          </div>
          <p className="text-lg sm:text-xl font-mono font-bold text-orange-300">
            {loading ? '...' : formatPKR(kpis.totalMaintenance)}
          </p>
          <p className="text-[11px] text-dim mt-1">{kpis.maintenanceCount} records</p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-dim text-xs mb-1.5">
            <span>Total Wages</span>
            <UserCheck className="w-4 h-4 text-purple-400" />
          </div>
          <p className="text-lg sm:text-xl font-mono font-bold text-purple-300">
            {loading ? '...' : formatPKR(kpis.totalWages)}
          </p>
          <p className="text-[11px] text-dim mt-1">{kpis.wageCount} records</p>
        </div>
      </div>

      {/* Operational KPIs + Net Revenue Equation Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-dim text-xs mb-1.5">
            <span>Cash Sales</span>
            <Banknote className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-lg sm:text-xl font-mono font-bold text-emerald-300">
            {formatPKR(kpis.cashRevenue)}
          </p>
          <p className="text-[11px] text-dim mt-1">
            {kpis.totalSales > 0
              ? `${Math.round((kpis.cashRevenue / kpis.totalSales) * 100)}% of sales`
              : '0%'}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-dim text-xs mb-1.5">
            <span>Online / Bank</span>
            <CreditCard className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-lg sm:text-xl font-mono font-bold text-sky-300">
            {formatPKR(kpis.onlineRevenue)}
          </p>
          <p className="text-[11px] text-dim mt-1">
            {kpis.totalSales > 0
              ? `${Math.round((kpis.onlineRevenue / kpis.totalSales) * 100)}% of sales`
              : '0%'}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-dim text-xs mb-1.5">
            <span>Avg Sale / Entry</span>
            <TrendingUp className="w-4 h-4 text-purple-400" />
          </div>
          <p className="text-lg sm:text-xl font-mono font-bold text-cream">
            {formatPKR(kpis.avgOrder)}
          </p>
          <p className="text-[11px] text-dim mt-1">{kpis.totalQty} total qty</p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-dim text-xs mb-1.5">
            <span>Discounts Given</span>
            <Percent className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-lg sm:text-xl font-mono font-bold text-amber-300">
            {formatPKR(kpis.totalDiscount)}
          </p>
          <p className="text-[11px] text-dim mt-1">Concessions</p>
        </div>

        <div className="glass-card rounded-2xl p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-dim text-xs mb-1.5">
            <span>Active Devices</span>
            <Laptop className="w-4 h-4 text-gold" />
          </div>
          <p className="text-lg sm:text-xl font-mono font-bold text-cream">
            {kpis.activeDevices}
          </p>
          <p className="text-[11px] text-dim mt-1">
            {devices.length} registered
          </p>
        </div>
      </div>

      {/* Sales vs Outflows Cashflow Breakdown */}
      <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-cream flex items-center gap-2">
              <ArrowDownRight className="w-4 h-4 text-gold" /> Net Revenue Breakdown
            </h3>
            <p className="text-xs text-dim">
              Total Sales ({formatPKR(kpis.totalSales)}) − Total Outflows ({formatPKR(kpis.totalOutflows)}) ={' '}
              <span
                className={`font-mono font-bold ${
                  kpis.totalRevenue >= 0 ? 'text-emerald-300' : 'text-red-300'
                }`}
              >
                {formatPKR(kpis.totalRevenue)}
              </span>
            </p>
          </div>
          <span className="text-xs font-mono text-dim">
            Outflows:{' '}
            <strong className="text-rose-300">
              {kpis.totalSales > 0
                ? `${Math.round((kpis.totalOutflows / kpis.totalSales) * 100)}%`
                : '0%'}
            </strong>{' '}
            of sales
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: 'Expenses', val: kpis.totalExpenses, color: 'bg-rose-400' },
            { label: 'Purchases', val: kpis.totalPurchases, color: 'bg-amber-400' },
            { label: 'Maintenance', val: kpis.totalMaintenance, color: 'bg-orange-400' },
            { label: 'Wages', val: kpis.totalWages, color: 'bg-purple-400' },
          ].map((item) => {
            const pct =
              kpis.totalOutflows > 0
                ? Math.round((item.val / kpis.totalOutflows) * 100)
                : 0;
            return (
              <div
                key={item.label}
                className="rounded-xl bg-[#040d1a] border border-white/10 p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-dim">{item.label}</span>
                  <span className="font-mono text-dim">{pct}%</span>
                </div>
                <p className="text-sm font-mono font-bold text-cream">
                  {formatPKR(item.val)}
                </p>
                <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${item.color} rounded-full transition-all duration-500`}
                    style={{ width: `${Math.max(pct, item.val > 0 ? 5 : 0)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Charts Row 1: Revenue Trend + Category Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 glass-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-cream">
                {datePreset === 'today' || datePreset === 'yesterday'
                  ? 'Hourly Sales Revenue'
                  : 'Daily Sales Revenue Trend'}
              </h3>
              <p className="text-xs text-dim">Cash vs Online breakdown</p>
            </div>
          </div>

          <div className="h-64 w-full">
            {trendData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-dim">
                No sales data in this period
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cashGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#34d399" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#34d399" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="onlineGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#8a9bb5', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#8a9bb5', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#071628',
                      border: '1px solid rgba(247,169,40,0.35)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#f0eee8',
                    }}
                    formatter={(value: number, name: string) => [
                      formatPKR(value),
                      name === 'cash' ? 'Cash' : 'Online',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="cash"
                    stackId="1"
                    stroke="#34d399"
                    strokeWidth={2}
                    fill="url(#cashGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="online"
                    stackId="1"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    fill="url(#onlineGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Category Share Donut */}
        <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-3 flex flex-col">
          <div>
            <h3 className="text-sm font-bold text-cream">Sales by Category</h3>
            <p className="text-xs text-dim">Revenue share across service types</p>
          </div>

          {categoryData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-dim py-12">
              No category data yet
            </div>
          ) : (
            <>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={70}
                      paddingAngle={3}
                    >
                      {categoryData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#071628',
                        border: '1px solid rgba(247,169,40,0.35)',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#f0eee8',
                      }}
                      formatter={(val: number) => [formatPKR(val), 'Revenue']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-1.5 overflow-y-auto max-h-36 pr-1">
                {categoryData.map((c, idx) => (
                  <div
                    key={c.name}
                    className="flex items-center justify-between text-xs gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                        }}
                      />
                      <span className="truncate text-cream/90">{c.name}</span>
                    </div>
                    <span className="font-mono text-gold shrink-0">
                      {formatPKR(c.value)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Charts Row 2: Top Services + Peak Hours */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-cream">Top Services by Revenue</h3>
            <p className="text-xs text-dim">Highest earning items in selected period</p>
          </div>

          <div className="h-64 w-full">
            {topServicesData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-dim">
                No sales yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topServicesData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                >
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: '#8a9bb5', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="shortName"
                    width={130}
                    tick={{ fill: '#f0eee8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#071628',
                      border: '1px solid rgba(247,169,40,0.35)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#f0eee8',
                    }}
                    formatter={(val: number) => [formatPKR(val), 'Revenue']}
                  />
                  <Bar dataKey="revenue" fill="#f7a928" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-cream">Peak Counter Hours</h3>
            <p className="text-xs text-dim">Order volume by hour of day</p>
          </div>

          <div className="h-64 w-full">
            {sales.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-dim">
                No hourly activity yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={peakHoursData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="hour"
                    tick={{ fill: '#8a9bb5', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#8a9bb5', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#071628',
                      border: '1px solid rgba(247,169,40,0.35)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#f0eee8',
                    }}
                    formatter={(val: number, name: string) => [
                      name === 'orders' ? `${val} entries` : formatPKR(val),
                      name === 'orders' ? 'Orders' : 'Revenue',
                    ]}
                  />
                  <Bar dataKey="orders" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Connected Devices Breakdown Card */}
      <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-cream flex items-center gap-2">
              <Laptop className="w-4 h-4 text-gold" /> Device-Wise Sales Activity
            </h3>
            <p className="text-xs text-dim">
              Kis device se kitni entries aur kitni sales hui hain
            </p>
          </div>
          <span className="text-xs font-mono text-gold">
            {deviceStats.length} Devices
          </span>
        </div>

        {deviceStats.length === 0 ? (
          <p className="text-xs text-dim py-4 text-center">
            No devices registered yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {deviceStats.map((d) => {
              const Icon =
                d.deviceType === 'mobile'
                  ? Smartphone
                  : d.deviceType === 'tablet'
                    ? Tablet
                    : Laptop;
              const pct = Math.round((d.revenue / maxDeviceRevenue) * 100);

              return (
                <div
                  key={d.id}
                  className="rounded-xl bg-[#040d1a] border border-white/10 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-gold/15 border border-gold/30 flex items-center justify-center text-gold shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-cream truncate">
                            {d.name}
                          </p>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                              d.status === 'active'
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                : 'bg-red-500/15 text-red-300 border border-red-500/30'
                            }`}
                          >
                            {d.status === 'active' ? 'Active' : 'Revoked'}
                          </span>
                        </div>
                        <p className="text-[11px] text-dim truncate">
                          @{d.username} · {d.platform}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-sm font-mono font-bold text-gold">
                        {formatPKR(d.revenue)}
                      </p>
                      <p className="text-[11px] text-dim">{d.entries} entries</p>
                    </div>
                  </div>

                  {/* Visual progress bar */}
                  <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-gold to-gold2 rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(pct, d.entries > 0 ? 4 : 0)}%` }}
                    />
                  </div>

                  <p className="text-[10px] text-dim">
                    Last seen: {formatDateTime(d.lastActiveAt)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
