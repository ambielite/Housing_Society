import { useDashboardFeedback } from '../../../lib/useDashboardFeedback.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Activity, AlertTriangle, BarChart3, CalendarDays, CarFront, CheckCircle2, ChevronRight,
  Download, FileSpreadsheet, FileText, Gauge, RefreshCw, Shield, Truck, Wallet,
} from 'lucide-react';
import PageContainer from '../../../components/layout/PageContainer';
import SocietyIdPrompt from '../../../components/ui/SocietyIdPrompt';
import useAuth from '../../../app/providers/useAuth';
import useSociety from '../../../app/store/useSociety';
import { getErrorMessage } from '../../../lib/axios';
import { dispatchActionToast } from '../../../lib/actionToastEvents';
import * as reportsApi from '../api/reportsCenter.api';
import legacyReportsApi from '../../reports/api/reports.api';
import { REPORT_GROUPS, REPORT_BY_KEY } from '../components/reportOptions';

const REQUESTS = {
  dashboard: reportsApi.getDashboard,
  vehicles: reportsApi.getVehicleReport,
  parking: reportsApi.getParkingReport,
  visitors: reportsApi.getVisitorReport,
  'gate-activity': reportsApi.getGateActivityReport,
  overstay: reportsApi.getOverstayReport,
  deliveries: reportsApi.getDeliveryReport,
  tickets: reportsApi.getTicketReport,
  sla: reportsApi.getSlaReport,
  'category-trends': reportsApi.getCategoryTrends,
  'vendor-outstanding': reportsApi.getVendorOutstanding,
  'vendor-contracts': reportsApi.getVendorContracts,
  'vendor-spend': reportsApi.getVendorSpend,
  'vendor-sla-performance': reportsApi.getVendorSlaPerformance,
  'procurement-summary': reportsApi.getProcurementSummary,
  'quotation-comparison': reportsApi.getQuotationComparison,
  'purchase-orders': reportsApi.getPurchaseOrderReport,
  'vendor-bills': reportsApi.getVendorBillReport,
  'amenity-details': reportsApi.getAmenityUtilization,
  'amenity-utilization': reportsApi.getAmenityUtilization,
  'amenity-bookings': reportsApi.getAmenityBookings,
  'kids-activities': reportsApi.getKidsActivitiesReport,
  advertisements: reportsApi.getAdvertisementsReport,
  'utility-meters': reportsApi.getUtilitySummary,
  'utility-readings': reportsApi.getUtilitySummary,
  'utility-summary': reportsApi.getUtilitySummary,
  'legacy-executive': legacyReportsApi.executive,
  'finance-dashboard': legacyReportsApi.finance,
  'bank-balance': legacyReportsApi.bankBalance,
  collection: legacyReportsApi.collection,
  arrears: legacyReportsApi.arrears,
  'income-expense': legacyReportsApi.incomeExpense,
  'society-operations': legacyReportsApi.operations,
  occupancy: legacyReportsApi.occupancy,
  residents: legacyReportsApi.residents,
  'legacy-visitors': legacyReportsApi.visitors,
  'gate-summary': legacyReportsApi.gate,
  'staff-summary': legacyReportsApi.staff,
  'patrol-summary': legacyReportsApi.patrols,
  'approvals-dashboard': legacyReportsApi.approvals,
  'approval-details': legacyReportsApi.approvalDetails,
  'approval-status': legacyReportsApi.approvalStatus,
  'approval-sla': legacyReportsApi.sla,
  'approval-payments': legacyReportsApi.payments,
};

const LABELS = {
  generatedAt: 'Generated at', totalVehicles: 'Total vehicles', activeVehicles: 'Active vehicles',
  employeeNameAndCode: 'Employee Name / Employee Code',
  twoWheelers: 'Two-wheelers', fourWheelers: 'Four-wheelers', otherVehicles: 'Other vehicles',
  totalParkingSlots: 'Total parking slots', activeSlots: 'Active slots', inactiveSlots: 'Inactive slots',
  occupiedSlots: 'Occupied slots', vacantSlots: 'Vacant slots', occupancyPercentage: 'Occupancy',
  totalPasses: 'Visitor passes', currentlyInside: 'Visitors inside', totalEntries: 'Gate entries', totalExits: 'Gate exits',
  total: 'Total', open: 'Open', acknowledged: 'Acknowledged', resolved: 'Resolved', avg_duration_minutes: 'Average overstay (min)',
  max_duration_minutes: 'Longest overstay (min)', totalDeliveries: 'Total deliveries', avgHandoverMinutes: 'Avg. handover (min)',
  parcelsStillStored: 'Parcels still stored', totalTickets: 'Total tickets', openTickets: 'Open tickets', closedTickets: 'Closed tickets',
  avgResponseHours: 'Avg. response (hours)', avgResolutionHours: 'Avg. resolution (hours)', avgRating: 'Average rating',
  totalTimers: 'SLA timers', met: 'SLA met', breached: 'Breached', running: 'Running', paused: 'Paused',
  runningButOverdue: 'Running but overdue', compliancePercentage: 'SLA compliance', totalBilled: 'Total billed',
  totalPaid: 'Total paid', totalOutstanding: 'Outstanding', totalOverdue: 'Overdue', totalContracts: 'Total contracts',
  totalValue: 'Contract value', expiringSoon: 'Expiring soon', totalPoValue: 'PO value', totalInvoiced: 'Invoiced',
  totalBookings: 'Bookings', cancellationRate: 'Cancellation rate', totalMeters: 'Total meters', totalConsumption: 'Consumption',
  totalAmount: 'Total amount',
  transactionCount: 'Transactions', incomeSource: 'Income source', residentName: 'Resident',
  flat: 'Flat / unit', paymentReference: 'Payment reference', paymentMethod: 'Payment method',
  incomeAmount: 'Income amount', expenseAmount: 'Expense amount',
  totalActivities: 'Total activities', registeredFamilies: 'Registered families',
  participatingChildren: 'Participating children', totalAdvertisements: 'Total advertisements',
  activeAdvertisements: 'Active advertisements', scheduledAdvertisements: 'Scheduled advertisements',
  expiredAdvertisements: 'Expired advertisements', inactiveAdvertisements: 'Inactive advertisements',
  totalViews: 'Total views', residentsReached: 'Residents reached',
  activityRows: 'Activities', advertisement_details: 'Advertisement details', activity_details: 'Activity details',
};

const humanize = (value) => String(value ?? '')
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  .replace(/[_-]+/g, ' ')
  .replace(/\b\w/g, (letter) => letter.toUpperCase());
const formatDurationMinutes = (value) => {
  const minutes = Number(value);
  if (!Number.isFinite(minutes) || minutes < 0) return String(value);
  const totalMinutes = Math.floor(minutes);
  return `${Math.floor(totalMinutes / 60)} hr ${totalMinutes % 60} min`;
};
const formatValue = (value, key = '') => {
  if (value === null || value === undefined || value === '') return '—';
  if (isUuid(value)) return '—';
  if (value instanceof Date) return value.toLocaleString('en-IN');
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return Array.isArray(value) ? `${value.length} records` : '[Details]';
  if (/(^|_)(working|overtime)_?minutes$|^(working|overtime)Minutes$/i.test(key)) return formatDurationMinutes(value);
  if (typeof value === 'number' && /(amount|value|paid|billed|outstanding|overdue|revenue|fee|spend|cost|totalpo|invoiced)/i.test(key)) {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value);
  }
  if (typeof value === 'number') return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value);
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return new Date(value).toLocaleString('en-IN');
  return String(value);
};
const displayLabel = (key) => LABELS[key] || humanize(key);
const isScalar = (value) => value === null || ['string', 'number', 'boolean'].includes(typeof value);
const normalizedField = (key) => String(key).replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
const isIdentifierField = (key) => /(^|_)(id|uuid|guid)($|_)/i.test(normalizedField(key));
const isUuid = (value) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
const isInternalField = (key) => isIdentifierField(key) || ['createdAt', 'updatedAt', 'deletedAt'].includes(key);
const isReportMetadata = (key) => ['generated_at', 'currency', 'available', 'period', 'response_time_definition', 'from_date', 'to_date', 'message'].includes(normalizedField(key));
const asRows = (value) => Array.isArray(value) ? value.filter((item) => item && typeof item === 'object') : [];

const visibleScalar = ([key, value]) => isScalar(value)
  && value !== null
  && value !== ''
  && !(typeof value === 'number' && value === 0)
  && !(typeof value === 'string' && /^-?0+(?:\.0+)?\s*%?$/.test(value.trim()))
  && !isInternalField(key)
  && !isReportMetadata(key)
  && !isUuid(value);
const isMetricValue = (value, key = '') => typeof value === 'number' && Number.isFinite(value)
  || typeof value === 'string' && /(total|count|amount|rate|percent|occupancy|balance|income|expense|paid|booked|capacity|revenue|outstanding|overdue|consumption|utilization|average|avg|open|closed|active|pending|available|vacant|occupied|collection|arrears|meter|sla|breach|tickets|vehicles|slots|visitors|entries|exits)/i.test(key)
    && /^-?\d+(?:\.\d+)?\s*%?$/.test(value.trim());
const hasVisibleRowData = (rows) => rows.some((row) => Object.entries(row).some(visibleScalar));
const hasReportData = (value, key = '') => {
  if (value === null || value === undefined || isInternalField(key) || isReportMetadata(key)) return false;
  if (Array.isArray(value)) return value.some((item) => item && typeof item === 'object' ? hasReportData(item) : visibleScalar([key, item]));
  if (value && typeof value === 'object') return Object.entries(value).some(([childKey, child]) => hasReportData(child, childKey));
  return visibleScalar([key, value]);
};

function StatusBadge({ value }) {
  const label = String(value ?? '').replaceAll('_', ' ').trim();
  const state = label.toLowerCase();
  const tone = /active|approved|complete|paid|issued|resolved|success|available|verified|delivered|received|closed/.test(state)
    ? 'success'
    : /pending|review|processing|progress|open|assigned|scheduled|draft|partial/.test(state)
      ? 'pending'
      : /cancel|reject|failed|inactive|overdue|breach|denied|expired/.test(state)
        ? 'danger'
        : 'neutral';
  return <span className={`rc-status-badge rc-status-${tone}`}>{humanize(label)}</span>;
}

function ReportTable({ title, rows, reportKey }) {
  const [expandedDescriptions, setExpandedDescriptions] = useState({});
  const displayRows = useMemo(() => rows.map((row) => {
    const employee = row.staff || row.Staff || row.employee || {};
    const employeeName = [
      employee.firstName ?? employee.first_name,
      employee.lastName ?? employee.last_name,
    ].filter(Boolean).join(' ');
    const employeeCode = employee.employeeCode ?? employee.employee_code ?? row.employeeCode ?? row.employee_code;
    const employeeNameAndCode = [employeeName, employeeCode].filter(Boolean).join(' / ');
    return employeeNameAndCode ? { ...row, employeeNameAndCode } : row;
  }), [rows]);
  const columns = useMemo(() => {
    const counts = new Map();
    const order = new Map();
    displayRows.slice(0, 100).forEach((row) => Object.entries(row).forEach(([key, value]) => {
      if (!visibleScalar([key, value])) return;
      if (!order.has(key)) order.set(key, order.size);
      counts.set(key, (counts.get(key) || 0) + 1);
    }));
    if (reportKey === 'income-expense') {
      const preferred = ['transactionDate', 'transactionType', 'incomeSource', 'residentName', 'flat', 'paymentReference', 'paymentMethod', 'description', 'incomeAmount', 'expenseAmount', 'status'];
      return preferred.filter((key) => displayRows.some((row) => visibleScalar([key, row[key]])));
    }
    return [...counts.keys()]
      .sort((a, b) => counts.get(b) - counts.get(a) || order.get(a) - order.get(b))
      .slice(0, 8)
      .sort((a, b) => a === 'employeeNameAndCode' ? -1 : b === 'employeeNameAndCode' ? 1 : 0);
  }, [displayRows, reportKey]);
  if (!rows.length || !columns.length) return null;
  return (
    <section className="rc-data-section">
      <div className="rc-section-title"><h3>{title}</h3><span>{rows.length.toLocaleString('en-IN')} {rows.length === 1 ? 'row' : 'rows'}</span></div>
      <div className="rc-table-wrap">
        <table className="table rc-table">
          <thead><tr>{columns.map((column) => <th key={column}>{displayLabel(column)}</th>)}</tr></thead>
          <tbody>{displayRows.map((row, index) => (
            <tr key={`${title}-${index}`}>
              {columns.map((column) => {
                const content = formatValue(row[column], column);
                const isAdDescription = reportKey === 'advertisements' && column === 'advertisement_details' && content.length > 220;
                const descriptionKey = `${title}-${index}`;
                return <td key={column}>
                  {/(status|availability)/i.test(column) && row[column] != null && row[column] !== ''
                    ? <StatusBadge value={row[column]} />
                    : isAdDescription
                      ? <><div className={`rc-description-cell${expandedDescriptions[descriptionKey] ? ' is-expanded' : ''}`}>{content}</div><button type="button" className="rc-description-toggle" onClick={() => setExpandedDescriptions((current) => ({ ...current, [descriptionKey]: !current[descriptionKey] }))}>{expandedDescriptions[descriptionKey] ? 'Show less' : 'Show more'}</button></>
                      : content}
                </td>;
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}

function MetricCards({ data, prefix = '' }) {
  const entries = Object.entries(data || {}).filter(([key, value]) => visibleScalar([key, value]) && isMetricValue(value, key) && key !== 'period' && key !== 'responseTimeDefinition');
  if (!entries.length) return null;
  return <div className="rc-metric-grid">{entries.map(([key, value]) => (
    <article className="rc-metric-card" key={`${prefix}${key}`}>
      <p>{displayLabel(key)}</p>
      <strong>{formatValue(value, key)}</strong>
    </article>
  ))}</div>;
}

function MiniBars({ title, rows }) {
  if (!rows.length) return null;
  const getLabel = (row) => row.category ?? row.day ?? row.month ?? row.name ?? row.status ?? row.vehicle_type ?? row.delivery_type ?? row.weekday ?? row.gate ?? row.utility ?? row.amenity ?? row.priority ?? row.type ?? 'Item';
  const getNumber = (row) => {
    for (const key of ['count', 'total', 'entries', 'bookings', 'amount', 'revenue', 'utilization_pct', 'twoWheelers']) {
      if (Number.isFinite(Number(row[key]))) return Number(row[key]);
    }
    return 0;
  };
  const values = rows.map(getNumber);
  const max = Math.max(...values, 1);
  return (
    <section className="rc-chart-card">
      <div className="rc-section-title"><h3>{title}</h3><span>{rows.length} groups</span></div>
      <div className="rc-bars">{rows.slice(0, 10).map((row, index) => {
        const value = getNumber(row);
        return <div className="rc-bar-row" key={`${getLabel(row)}-${index}`}>
          <span title={String(getLabel(row))}>{humanize(getLabel(row))}</span>
          <div className="rc-bar-track"><div className="rc-bar-fill" style={{ width: `${Math.max(value > 0 ? 3 : 0, value / max * 100)}%` }} /></div>
          <b>{formatValue(value, 'count')}</b>
        </div>;
      })}</div>
    </section>
  );
}

function ReportResults({ data, report }) {
  if (!data || typeof data !== 'object') return <div className="rc-empty">No report data was returned.</div>;
  if (report.key === 'dashboard') {
    const groups = [
      { key: 'vehicles', title: 'Vehicles', icon: CarFront },
      { key: 'parking', title: 'Parking', icon: Gauge },
      { key: 'security', title: 'Security & gate', icon: Shield },
      { key: 'workflow', title: 'Helpdesk & workflow', icon: Activity },
      { key: 'vendors', title: 'Vendors', icon: Truck },
      { key: 'amenities', title: 'Amenities', icon: CalendarDays },
      { key: 'utilities', title: 'Utilities', icon: BarChart3 },
    ];
    return <>
      <div className="rc-dashboard-note"><Activity size={17} /><span>Snapshot generated {data.generatedAt ? new Date(data.generatedAt).toLocaleString('en-IN') : 'by the reports service'}. </span></div>
      <div className="rc-dashboard-grid">{groups.filter((group) => data[group.key]).map((group) => {
        const Icon = group.icon;
        return <article className="rc-dashboard-card" key={group.key}>
          <div className="rc-dashboard-card-head"><span className="rc-icon-tile"><Icon size={19} /></span><h3>{group.title}</h3></div>
          <div className="rc-dashboard-values">{Object.entries(data[group.key]).filter(visibleScalar).map(([key, value]) => <div key={key}><span>{displayLabel(key)}</span><strong>{formatValue(value, key)}</strong></div>)}</div>
        </article>;
      })}</div>
    </>;
  }

  const reportData = report.key === 'amenity-details'
    ? { byAmenity: data.byAmenity }
    : report.key === 'amenity-utilization'
      ? {
        totalCapacity: data.totalCapacity,
        totalBooked: data.totalBooked,
        overallUtilizationPercentage: data.overallUtilizationPercentage,
        totalRevenue: data.totalRevenue,
        totalCancellations: data.totalCancellations,
        totalExpired: data.totalExpired,
        totalNoShows: data.totalNoShows,
        cancellationRate: data.cancellationRate,
        peakDemandByWeekday: data.peakDemandByWeekday,
      }
      : report.key === 'utility-meters'
    ? { totalMeters: data.totalMeters, metersByTypeAndStatus: data.metersByTypeAndStatus, meterDetails: data.meterDetails }
    : report.key === 'utility-readings'
      ? { readingsByStatus: data.readingsByStatus, meterReadingDetails: data.meterReadingDetails }
      : report.key === 'utility-summary'
        ? { billing: data.billing, rows: data.rows }
        : data;
  const scalarData = {};
  const nestedSections = [];
  const arrays = [];
  const seenRowSets = new Set();
  Object.entries(reportData).forEach(([key, value]) => {
    if (key === 'society' || isReportMetadata(key)) return;
    if (visibleScalar([key, value])) scalarData[key] = value;
    else if (Array.isArray(value)) {
      const rows = asRows(value);
      if (hasVisibleRowData(rows)) {
        const signature = JSON.stringify(rows);
        if (!seenRowSets.has(signature)) {
          seenRowSets.add(signature);
          arrays.push({ key, title: displayLabel(key), rows });
        }
      }
      else if (key === 'rows') arrays.push({ key, title: 'Detail rows', rows: [] });
    } else if (value && typeof value === 'object') {
      const scalar = Object.fromEntries(Object.entries(value).filter(visibleScalar));
      const list = Object.entries(value).filter(([, item]) => {
        if (!Array.isArray(item)) return false;
        const rows = asRows(item);
        if (!hasVisibleRowData(rows)) return false;
        const signature = JSON.stringify(rows);
        if (seenRowSets.has(signature)) return false;
        seenRowSets.add(signature);
        return true;
      });
      if (Object.keys(scalar).length || list.length) nestedSections.push({ key, title: displayLabel(key), scalar, arrays: list.map(([name, items]) => ({ key: name, title: displayLabel(name), rows: asRows(items) })) });
    }
  });
  delete scalarData.period;
  const chartArrays = arrays.filter(({ key, rows }) => rows.length > 1 && /(status|day|trend|category|gate|area|type|weekday|utilization|priority|credential)/i.test(key));
  const chartKeys = new Set(chartArrays.map((item) => item.key));
  const reportNotes = Object.entries(scalarData).filter(([key, value]) => /note|description|explanation/i.test(key) && typeof value === 'string' && !isMetricValue(value, key));
  return <>
    {reportData.responseTimeDefinition && <p className="rc-explainer">{reportData.responseTimeDefinition}</p>}
    <MetricCards data={scalarData} />
    {reportNotes.map(([key, value]) => <div className="rc-report-note" key={key}><strong>{displayLabel(key)}</strong><p>{value}</p></div>)}
    {nestedSections.map((section) => <section className="rc-nested-section" key={section.key}>
      {Object.keys(section.scalar).length > 0 && <><div className="rc-section-title"><h3>{section.title}</h3></div><MetricCards data={section.scalar} prefix={`${section.key}-`} /></>}
      {section.arrays.map((item) => <ReportTable key={`${section.key}-${item.key}`} title={item.title} rows={item.rows} reportKey={report.key} />)}
    </section>)}
    {chartArrays.map((item) => <MiniBars key={`chart-${item.key}`} title={`${item.title} overview`} rows={item.rows} />)}
    {arrays.filter((item) => !chartKeys.has(item.key)).map((item) => <ReportTable key={item.key} title={item.title} rows={item.rows} reportKey={report.key} />)}
    {!Object.entries(scalarData).some(([key, value]) => isMetricValue(value, key)) && !reportNotes.length && !nestedSections.length && !arrays.some((item) => item.rows.length) && !reportData.responseTimeDefinition && <div className="rc-empty">No records match the selected filters.</div>}
  </>;
}

export default function ReportsCenterPage() {
  const { hasPermission, hasAnyPermission, hasRole } = useAuth();
  const { societyId } = useSociety();
  const { pathname } = useLocation();
  const isSuperAdmin = hasRole('SUPER_ADMIN');
  const routeSection = pathname.startsWith('/reports/') ? pathname.split('/')[2] : '';
  const initialGroup = ({ finance: 'finance', operations: 'operations', security: 'security', approvals: 'approvals', community: 'community', advertisements: 'advertisements' })[routeSection] || 'dashboard';
  const initialReport = ({
    finance: 'finance-dashboard',
    operations: 'society-operations',
    security: 'staff-summary',
    approvals: 'approvals-dashboard',
    community: 'kids-activities',
    advertisements: 'advertisements',
  })[routeSection] || 'dashboard';
  const visibleGroups = useMemo(() => REPORT_GROUPS.map((group) => ({
    ...group,
    reports: group.reports.filter((report) => hasPermission(report.permission)),
  })).filter((group) => group.reports.length > 0), [hasPermission]);

  const [activeGroup, setActiveGroup] = useState(initialGroup);
  const [reportKey, setReportKey] = useState(initialReport);
  const [selectedRecordId, setSelectedRecordId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [includeRows, setIncludeRows] = useState(true);
  const [limit, setLimit] = useState('500');
  const [rfqId, setRfqId] = useState('');
  const [rfqOptions, setRfqOptions] = useState([]);
  const [rfqOptionsLoading, setRfqOptionsLoading] = useState(false);
  const [rfqOptionsError, setRfqOptionsError] = useDashboardFeedback('', 'error');
  const [expiringInDays, setExpiringInDays] = useState('30');
  const [data, setData] = useState(null);
  const requestRef = useRef(0);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState('');
  const [error, setError] = useDashboardFeedback('', 'error');
  const [notice, setNotice] = useDashboardFeedback('', 'success');

  const currentGroup = visibleGroups.find((group) => group.key === activeGroup) || visibleGroups[0];
  const currentReport = REPORT_BY_KEY[reportKey] || currentGroup?.reports[0];
  const isRecordSelectableReport = ['kids-activities', 'advertisements'].includes(currentReport?.key);
  const availableRecords = useMemo(() => currentReport?.key === 'kids-activities'
    ? asRows(data?.activityRows)
    : currentReport?.key === 'advertisements'
      ? asRows(data?.rows)
      : [], [currentReport?.key, data]);
  const recordIdField = currentReport?.key === 'kids-activities' ? 'activity_id' : 'advertisement_id';
  const selectedReportData = useMemo(() => {
    if (!selectedRecordId || !data || !isRecordSelectableReport) return data;
    if (currentReport.key === 'kids-activities') {
      return {
        ...data,
        reportSummary: undefined,
        activityRows: asRows(data.activityRows).filter((row) => row.activity_id === selectedRecordId),
        registrations: asRows(data.registrations).filter((row) => row.activity_id === selectedRecordId),
      };
    }
    return {
      ...data,
      reportSummary: undefined,
      rows: asRows(data.rows).filter((row) => row.advertisement_id === selectedRecordId),
    };
  }, [currentReport?.key, data, isRecordSelectableReport, selectedRecordId]);
  const canExport = Boolean(currentReport && hasPermission('REPORT_EXPORT'));
  const needsSociety = isSuperAdmin && !societyId;

  useEffect(() => {
    if (!currentReport?.rfqId) {
      setRfqOptions([]);
      setRfqId('');
      setRfqOptionsError('');
      return undefined;
    }

    let cancelled = false;
    setRfqOptions([]);
    setRfqId('');
    setRfqOptionsError('');
    setRfqOptionsLoading(true);
    reportsApi.listProcurementRfqs(isSuperAdmin && societyId ? { societyId } : {})
      .then((result) => {
        if (cancelled) return;
        const rows = Array.isArray(result) ? result : result?.rfqs || result?.data || [];
        setRfqOptions(Array.isArray(rows) ? rows : []);
      })
      .catch((err) => {
        if (!cancelled) setRfqOptionsError(getErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setRfqOptionsLoading(false);
      });

    return () => { cancelled = true; };
  }, [currentReport?.rfqId, isSuperAdmin, societyId]);

  useEffect(() => {
    if (!visibleGroups.length) return;
    const group = visibleGroups.find((item) => item.key === activeGroup) || visibleGroups[0];
    if (group.key !== activeGroup) setActiveGroup(group.key);
    if (!group.reports.some((report) => report.key === reportKey)) setReportKey(group.reports[0].key);
  }, [visibleGroups, activeGroup, reportKey]);

  useEffect(() => {
    if (!selectedRecordId || loading || !data || !isRecordSelectableReport) return;
    if (!availableRecords.some((record) => record[recordIdField] === selectedRecordId)) setSelectedRecordId('');
  }, [availableRecords, data, isRecordSelectableReport, loading, recordIdField, selectedRecordId]);

  const makeParams = useCallback((report) => {
    const params = {};
    if (isSuperAdmin && societyId) params.societyId = societyId;
    if (report?.legacy) {
      const legacySocietyId = societyId || localStorage.getItem('selectedSocietyId');
      if (legacySocietyId) params.societyId = legacySocietyId;
    }
    if (report?.dates) {
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;
    }
    // The contracts and quotation-comparison schemas intentionally accept a narrower query.
    if (report?.key !== 'dashboard' && !report?.rfqId && !report?.expiringDays) {
      params.includeRows = ['kids-activities', 'advertisements'].includes(report.key) || includeRows;
      params.limit = Number(limit) || 500;
    }
    if (report?.rfqId) params.rfqId = rfqId.trim();
    if (report?.expiringDays) params.expiringInDays = Number(expiringInDays) || 30;
    return params;
  }, [isSuperAdmin, societyId, fromDate, toDate, includeRows, limit, rfqId, expiringInDays]);

  const runReport = useCallback(async (key = reportKey) => {
    const report = REPORT_BY_KEY[key];
    if (!report) return;
    if (needsSociety) { setError('Select a society before loading reports.'); return; }
    if (fromDate && toDate && fromDate > toDate) { setError('The end date cannot be earlier than the start date.'); return; }
    if (report.rfqId && !rfqId) { setError('Select an RFQ to compare its quotations.'); return; }
    const requestId = ++requestRef.current;
    setLoading(true); setData(null); setError(''); setNotice('');
    try {
      const result = await REQUESTS[key](makeParams(report));
      if (requestId === requestRef.current) {
        if (hasReportData(result)) {
          setData(result || {});
        } else {
          // Keep the selected report available even when this filter returns
          // no populated values. Empty data should affect its results only,
          // never remove the report from its section or selector.
          setData(result || {});
        }
      }
    } catch (err) {
      if (requestId === requestRef.current) {
        setData(null);
        setError(getErrorMessage(err));
      }
    } finally { if (requestId === requestRef.current) setLoading(false); }
  }, [reportKey, needsSociety, fromDate, toDate, rfqId, makeParams]);

  useEffect(() => {
    if (needsSociety || !currentReport || currentReport.rfqId || !hasAnyPermission(currentReport.permission)) return;
    runReport(currentReport.key);
  // Run automatically when the report changes; filter changes are applied using the Run report button.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportKey, needsSociety]);

  const chooseGroup = (group) => {
    requestRef.current += 1;
    setLoading(false);
    setActiveGroup(group.key);
    setReportKey(group.reports[0].key);
    setData(null); setSelectedRecordId(''); setError(''); setNotice('');
  };

  const chooseReport = (key) => { requestRef.current += 1; setLoading(false); setReportKey(key); setSelectedRecordId(''); setData(null); setError(''); setNotice(''); };

  const exportReport = async (format, recordId = '') => {
    if (!canExport || !['csv', 'pdf', 'xlsx'].includes(format)) return;
    if (needsSociety) { dispatchActionToast('error', 'Select a society before exporting reports.'); return; }
    if (fromDate && toDate && fromDate > toDate) { dispatchActionToast('error', 'The end date cannot be earlier than the start date.'); return; }
    if (currentReport.rfqId && !rfqId) { dispatchActionToast('error', 'Select an RFQ to compare its quotations.'); return; }
    setExporting(format); setError(''); setNotice('');
    try {
      const selectedExportId = recordId || (isRecordSelectableReport ? selectedRecordId : '');
      const response = currentReport.exportKey
        ? await reportsApi.downloadReport(currentReport.exportKey, { ...makeParams(currentReport), includeRows: true }, format)
        : await reportsApi.downloadReportData(
          currentReport.key,
          { ...makeParams(currentReport), limit: Number(limit) || 500, ...(selectedExportId ? { recordId: selectedExportId } : {}) },
          format
        );
      const mimeExtension = format === 'xlsx' ? 'xlsx' : format;
      const downloadBlob = response.data instanceof Blob
        ? response.data
        : new Blob([response.data], { type: format === 'pdf' ? 'application/pdf' : undefined });
      if (format === 'pdf') {
        const signature = downloadBlob.size >= 5 ? await downloadBlob.slice(0, 5).text() : '';
        if (signature !== '%PDF-') {
          let message = 'The server did not return a valid PDF. Please retry the report.';
          try {
            const payload = JSON.parse(await downloadBlob.text());
            message = payload.message || message;
          } catch { /* keep the PDF-specific fallback */ }
          dispatchActionToast('error', message);
          return;
        }
      }
      const disposition = response.headers?.['content-disposition'] || '';
      const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || `reports-${currentReport.exportKey || currentReport.key}.${mimeExtension}`;
      const blobUrl = window.URL.createObjectURL(downloadBlob);
      const anchor = document.createElement('a'); anchor.href = blobUrl; anchor.download = filename;
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
      dispatchActionToast('success', `${format.toUpperCase()} report downloaded.`);
    } catch (err) {
      if (err.response?.status === 403) {
        dispatchActionToast('error', 'Your account does not have permission to export reports.');
      } else if (err.response?.data instanceof Blob) {
        try {
          const payload = JSON.parse(await err.response.data.text());
          dispatchActionToast('error', payload.message || 'Could not export this report.');
        } catch {
          dispatchActionToast('error', 'Could not export this report. Please try again.');
        }
      } else {
        dispatchActionToast('error', getErrorMessage(err));
      }
    } finally { setExporting(''); }
  };

  if (!visibleGroups.length) return <PageContainer className="reports-center-page" eyebrow="REPORTING & ANALYTICS" title="Reports Center" subtitle="Reports available to your account"><div className="rc-empty">Your account does not have access to any reports in this module.</div></PageContainer>;
  if (needsSociety) return <PageContainer className="reports-center-page" eyebrow="REPORTING & ANALYTICS" title="Reports Center" subtitle="Choose a society to view its reporting data"><SocietyIdPrompt /></PageContainer>;

  const selectedGroup = visibleGroups.find((group) => group.key === activeGroup) || currentGroup;
  const showFilters = Boolean(currentReport?.dates || currentReport?.rfqId || currentReport?.expiringDays);

  return (
    <PageContainer
      className="reports-center-page"
      eyebrow="REPORTING & ANALYTICS"
      title="Reports Center"
      subtitle="Explore operational performance and export the reports your role is allowed to access."
      actions={<button type="button" className="btn btn-secondary" onClick={() => runReport()} disabled={loading}><RefreshCw size={15} className={loading ? 'rc-spin' : ''} /> Refresh</button>}
    >
      <div className="rc-overview-strip">
        <div><span className="rc-overview-icon"><BarChart3 size={19} /></span><div><strong>Reports & analytics</strong></div></div>
        <span className="rc-overview-caption"><Shield size={14} /> Permission-aware access</span>
      </div>

      <div className="rc-group-tabs" role="tablist" aria-label="Report categories">
        {visibleGroups.map((group) => <button type="button" key={group.key} role="tab" aria-selected={activeGroup === group.key} className={`rc-group-tab${activeGroup === group.key ? ' active' : ''}`} onClick={() => chooseGroup(group)}>{group.label}<ChevronRight size={14} /></button>)}
      </div>
      <section className="rc-workspace">
        <div className="rc-report-heading">
          <div><p className="rc-eyebrow">{selectedGroup?.label || 'Reports'}</p><h2>{currentReport?.title || 'Select a report'}</h2><p>{currentReport?.description || 'Choose a report and apply filters.'}</p></div>
          <div className="rc-report-count"><FileText size={16} /> {selectedGroup?.reports.length || 0} reports in section</div>
        </div>

        <div className="rc-controls">
          <div className="rc-control rc-report-select"><label htmlFor="rc-report">Report</label><select id="rc-report" className="input" value={reportKey} onChange={(event) => chooseReport(event.target.value)}>{selectedGroup?.reports.map((report) => <option key={report.key} value={report.key}>{report.label}</option>)}</select></div>
          {showFilters && currentReport?.dates && <>
            <div className="rc-control"><label htmlFor="rc-from">From date</label><input id="rc-from" className="input" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></div>
            <div className="rc-control"><label htmlFor="rc-to">To date</label><input id="rc-to" className="input" type="date" min={fromDate || undefined} value={toDate} onChange={(event) => setToDate(event.target.value)} /></div>
          </>}
          {currentReport?.expiringDays && <div className="rc-control"><label htmlFor="rc-expiry">Expiring within</label><select id="rc-expiry" className="input" value={expiringInDays} onChange={(event) => setExpiringInDays(event.target.value)}>{[7, 15, 30, 60, 90, 180, 365].map((days) => <option key={days} value={days}>{days} days</option>)}</select></div>}
          {currentReport?.rfqId && <div className="rc-control rc-rfq-control"><label htmlFor="rc-rfq">RFQ</label><select id="rc-rfq" className="input" value={rfqId} onChange={(event) => setRfqId(event.target.value)} disabled={rfqOptionsLoading || Boolean(rfqOptionsError)}><option value="">{rfqOptionsLoading ? 'Loading RFQs...' : rfqOptionsError ? 'RFQs could not be loaded' : rfqOptions.length ? 'Select an RFQ' : 'No RFQs found for this society'}</option>{rfqOptions.map((rfq) => <option key={rfq.id} value={rfq.id}>{rfq.rfq_no} · {rfq.request_no} · {String(rfq.status || '').replaceAll('_', ' ')}</option>)}</select>{rfqOptionsError && <p className="field-hint">{rfqOptionsError}</p>}</div>}
          {!currentReport?.rfqId && !currentReport?.expiringDays && currentReport?.key !== 'dashboard' && <div className="rc-control rc-limit-control"><label htmlFor="rc-limit">Detail row limit</label><select id="rc-limit" className="input" value={limit} onChange={(event) => setLimit(event.target.value)}>{[100, 250, 500, 1000, 2500, 5000].map((count) => <option key={count} value={count}>{count.toLocaleString('en-IN')} rows</option>)}</select></div>}
          {isRecordSelectableReport && <div className="rc-control rc-record-select"><label htmlFor="rc-record">{currentReport.key === 'kids-activities' ? 'Select activity' : 'Select advertisement'}</label><select id="rc-record" className="input" value={selectedRecordId} onChange={(event) => setSelectedRecordId(event.target.value)} disabled={loading || !availableRecords.length}><option value="">All {currentReport.key === 'kids-activities' ? 'activities' : 'advertisements'}</option>{availableRecords.map((record) => {
            const id = record[recordIdField];
            const name = currentReport.key === 'kids-activities' ? record.activity : record.advertisement;
            const date = currentReport.key === 'kids-activities' ? record.activity_date : record.starts_on;
            return <option key={id} value={id}>{name || 'Untitled'}{date ? ` — ${date}` : ''}</option>;
          })}</select>{loading && <span className="field-hint">Loading records…</span>}{!loading && !availableRecords.length && <span className="field-hint">No records available for these filters.</span>}</div>}
          {currentReport?.key !== 'dashboard' && !currentReport?.rfqId && !currentReport?.expiringDays && !isRecordSelectableReport && <label className="rc-include-rows"><input type="checkbox" checked={includeRows} onChange={(event) => setIncludeRows(event.target.checked)} /> Include detail rows</label>}
          <button type="button" className="btn btn-primary rc-run-button" onClick={() => runReport()} disabled={loading || exporting !== ''}><Activity size={15} /> {loading ? 'Loading…' : 'Run report'}</button>
        </div>

        {canExport && <div className="rc-export-row"><div>
          {/* CSV export button is intentionally hidden; uncomment to restore it.
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => exportReport('csv')} disabled={Boolean(exporting)}><FileText size={14} /> {exporting === 'csv' ? 'Preparing…' : 'CSV'}</button>
          */}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => exportReport('pdf')} disabled={Boolean(exporting)}><FileText size={14} /> {exporting === 'pdf' ? 'Preparing…' : 'PDF'}</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => exportReport('xlsx')} disabled={Boolean(exporting)}><FileSpreadsheet size={14} /> {exporting === 'xlsx' ? 'Preparing…' : 'Excel'}</button>
        </div></div>}

        {error && <div className="rc-message rc-message-error"><AlertTriangle size={17} /><span>{error}</span><button type="button" onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}
        {notice && <div className="rc-message rc-message-success"><CheckCircle2 size={17} /><span>{notice}</span><button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">×</button></div>}

        <div className="rc-results-head"><div><h3>Report results</h3><p>{fromDate || toDate ? `Date range: ${fromDate || 'start'} – ${toDate || 'today'}` : 'Showing the data returned by the selected report endpoint.'}</p></div>{loading && <span className="rc-loading-label"><span className="rc-loading-dot" /> Loading report</span>}</div>
        {loading && !data ? <div className="rc-loading-state"><span className="rc-spinner" /> Loading report data…</div> : data ? <ReportResults data={selectedReportData} report={currentReport} /> : <div className="rc-empty"><Wallet size={24} /><strong>No report loaded yet</strong><span>Run this report to load the latest data from the backend.</span></div>}
        {currentReport?.key === 'parking' && <p className="rc-footnote">The selected dates filter parking visits only; slot and allocation totals reflect the current state.</p>}
        {currentReport?.key === 'procurement-summary' && <p className="rc-footnote">This report provides summary counts and amounts; flat-row exports are not supported by the API.</p>}
      </section>
    </PageContainer>
  );
}
