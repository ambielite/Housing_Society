export const REPORT_GROUPS = [
  {
    key: 'dashboard', label: 'Overview', permission: 'REPORT_DASHBOARD_READ', reports: [
      { key: 'dashboard', label: 'Executive dashboard', title: 'Executive dashboard', permission: 'REPORT_DASHBOARD_READ', exportable: false, dates: false },
      { key: 'legacy-executive', label: 'Society executive dashboard', title: 'Society executive dashboard', description: 'Executive metrics from the society reports service.', permission: 'REPORT_DASHBOARD_READ', legacy: true, exportable: false, dates: true },
    ],
  },
  {
    key: 'finance', label: 'Finance', permission: 'REPORT_FINANCE_READ', reports: [
      { key: 'finance-dashboard', label: 'Finance dashboard', title: 'Finance dashboard', permission: 'REPORT_FINANCE_READ', legacy: true, exportable: false, dates: true },
      { key: 'bank-balance', label: 'Bank balance', title: 'Bank balance report', permission: 'REPORT_FINANCE_READ', legacy: true, exportable: false, dates: true },
      { key: 'collection', label: 'Collections', title: 'Collections report', permission: 'REPORT_FINANCE_READ', legacy: true, exportable: false, dates: true },
      { key: 'arrears', label: 'Arrears', title: 'Arrears report', permission: 'REPORT_FINANCE_READ', legacy: true, exportable: false, dates: true },
      { key: 'income-expense', label: 'Income & expense', title: 'Income and expense report', permission: 'REPORT_FINANCE_READ', legacy: true, exportable: false, dates: true },
    ],
  },
  {
    key: 'operations', label: 'Operations', permission: 'REPORT_OPERATIONS_READ', reports: [
      { key: 'society-operations', label: 'Operations dashboard', title: 'Operations dashboard', permission: 'REPORT_OPERATIONS_READ', legacy: true, exportable: false, dates: true },
      { key: 'occupancy', label: 'Occupancy', title: 'Occupancy report', permission: 'REPORT_OPERATIONS_READ', legacy: true, exportable: false, dates: true },
      { key: 'residents', label: 'Residents', title: 'Resident report', permission: 'REPORT_OPERATIONS_READ', legacy: true, exportable: false, dates: true },
      { key: 'vehicles', label: 'Vehicles', title: 'Vehicles report', permission: 'REPORT_OPERATIONS_READ', exportKey: 'vehicles', dates: false },
      { key: 'parking', label: 'Parking', title: 'Parking report', permission: 'REPORT_OPERATIONS_READ', exportable: false, dates: true },
    ],
  },
  {
    key: 'security', label: 'Security', permission: 'REPORT_SECURITY_READ', reports: [
      { key: 'visitors', label: 'Visitor activity', title: 'Visitor activity report', permission: 'REPORT_SECURITY_READ', exportKey: 'visitors', dates: true },
      { key: 'gate-activity', label: 'Gate activity', title: 'Gate activity report', permission: 'REPORT_SECURITY_READ', exportKey: 'gate-activity', dates: true },
      { key: 'overstay', label: 'Overstay alerts', title: 'Overstay report', permission: 'REPORT_SECURITY_READ', exportKey: 'overstay', dates: true },
      { key: 'deliveries', label: 'Deliveries', title: 'Delivery report', permission: 'REPORT_SECURITY_READ', exportKey: 'deliveries', dates: true },
      { key: 'legacy-visitors', label: 'Visitor summary', title: 'Visitor summary', permission: 'REPORT_SECURITY_READ', legacy: true, exportable: false, dates: true },
      { key: 'gate-summary', label: 'Gate summary', title: 'Gate summary', permission: 'REPORT_SECURITY_READ', legacy: true, exportable: false, dates: true },
      { key: 'staff-summary', label: 'Staff summary', title: 'Staff summary', permission: 'REPORT_SECURITY_READ', legacy: true, exportable: false, dates: true },
      { key: 'patrol-summary', label: 'Patrol summary', title: 'Patrol summary', permission: 'REPORT_SECURITY_READ', legacy: true, exportable: false, dates: true },
    ],
  },
  {
    key: 'approvals', label: 'Approvals & SLA', permission: 'REPORT_APPROVAL_READ', reports: [
      { key: 'approvals-dashboard', label: 'Approvals dashboard', title: 'Approvals dashboard', permission: 'REPORT_APPROVAL_READ', legacy: true, exportable: false, dates: true },
      { key: 'approval-details', label: 'Approval detail', title: 'Approval detail report', permission: 'REPORT_APPROVAL_READ', legacy: true, exportable: false, dates: true },
      { key: 'approval-status', label: 'Approval status', title: 'Approval status report', permission: 'REPORT_APPROVAL_READ', legacy: true, exportable: false, dates: true },
      { key: 'approval-sla', label: 'Approval processing SLA', title: 'Approval processing SLA report', permission: 'REPORT_APPROVAL_READ', legacy: true, exportable: false, dates: true },
      { key: 'approval-payments', label: 'Payments', title: 'Payments report', permission: 'REPORT_APPROVAL_READ', legacy: true, exportable: false, dates: true },
    ],
  },
  {
    key: 'helpdesk', label: 'Helpdesk', permission: 'REPORT_HELPDESK_READ', reports: [
      { key: 'tickets', label: 'Tickets', title: 'Helpdesk ticket report', permission: 'REPORT_HELPDESK_READ', exportKey: 'tickets', dates: true },
      { key: 'sla', label: 'Ticket SLA compliance', title: 'Helpdesk ticket SLA compliance', permission: 'REPORT_HELPDESK_READ', exportKey: 'sla-breaches', dates: true },
      { key: 'category-trends', label: 'Category trends', title: 'Ticket category trends', permission: 'REPORT_HELPDESK_READ', exportKey: 'category-trends', dates: true },
    ],
  },
  {
    key: 'vendors', label: 'Vendors', permission: 'REPORT_VENDOR_READ', reports: [
      { key: 'vendor-outstanding', label: 'Outstanding invoices', title: 'Vendor outstanding report', permission: 'REPORT_VENDOR_READ', exportKey: 'vendor-outstanding', dates: false },
      { key: 'vendor-contracts', label: 'Contracts & expiry', title: 'Vendor contract report', permission: 'REPORT_VENDOR_READ', exportKey: 'vendor-contracts', dates: false, expiringDays: true },
      { key: 'vendor-spend', label: 'Vendor spend', title: 'Vendor spend report', permission: 'REPORT_VENDOR_READ', exportKey: 'vendor-spend', dates: true },
      { key: 'vendor-sla-performance', label: 'SLA performance', title: 'Vendor SLA performance', permission: 'REPORT_VENDOR_READ', exportKey: 'vendor-sla-performance', dates: true },
    ],
  },
  {
    key: 'procurement', label: 'Procurement', permission: 'REPORT_PROCUREMENT_READ', reports: [
      { key: 'procurement-summary', label: 'Procurement summary', title: 'Procurement summary', permission: 'REPORT_PROCUREMENT_READ', exportable: false, dates: true },
      { key: 'quotation-comparison', label: 'Quotation comparison', title: 'RFQ quotation comparison', permission: 'REPORT_PROCUREMENT_READ', exportKey: 'quotation-comparison', dates: false, rfqId: true },
      { key: 'purchase-orders', label: 'Purchase orders', title: 'Purchase order report', permission: 'REPORT_PROCUREMENT_READ', exportKey: 'purchase-orders', dates: true },
      { key: 'vendor-bills', label: 'Vendor bills', title: 'Vendor bill report', permission: 'REPORT_PROCUREMENT_READ', exportKey: 'vendor-bills', dates: true },
    ],
  },
  {
    key: 'community', label: 'Community', permission: 'COMMUNITY_EVENT_READ', reports: [
      { key: 'kids-activities', label: 'Kids activities', title: 'Kids Activities report', description: 'Activities scheduled for children, including registration totals and participating children.', permission: 'COMMUNITY_EVENT_READ', dates: true },
    ],
  },
  {
    key: 'advertisements', label: 'Advertisement', permission: 'ADVERTISEMENT_READ', reports: [
      { key: 'advertisements', label: 'Advertisements', title: 'Advertisement report', description: 'Resident advertisements, their active dates, status and view totals.', permission: 'ADVERTISEMENT_READ', dates: true },
    ],
  },
  {
    key: 'amenities', label: 'Amenities', permission: 'REPORT_AMENITY_READ', reports: [
      { key: 'amenity-details', label: 'Amenity details', title: 'Amenity details report', permission: 'REPORT_AMENITY_READ', dates: true },
      { key: 'amenity-utilization', label: 'Utilization & revenue', title: 'Amenity utilization report', permission: 'REPORT_AMENITY_READ', dates: true },
      { key: 'amenity-bookings', label: 'Bookings', title: 'Amenity bookings report', permission: 'REPORT_AMENITY_READ', dates: true },
    ],
  },
  {
    key: 'utilities', label: 'Utilities', permission: 'REPORT_UTILITY_READ', reports: [
      { key: 'utility-meters', label: 'Meters', title: 'Utility meter details', permission: 'REPORT_UTILITY_READ', dates: false },
      { key: 'utility-readings', label: 'Meter readings', title: 'Meter reading details', permission: 'REPORT_UTILITY_READ', dates: true },
      { key: 'utility-summary', label: 'Consumption & bills', title: 'Utility consumption and billing', permission: 'REPORT_UTILITY_READ', dates: true },
    ],
  },
];

export const REPORT_BY_KEY = Object.fromEntries(REPORT_GROUPS.flatMap((group) => group.reports.map((report) => [report.key, report])));
