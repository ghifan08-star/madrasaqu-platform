// Entry permissions for domain workspaces. Backend endpoints remain authoritative.
// null means the authenticated user's own endpoint has no domain permission gate.
const modulePermissions: Record<string, readonly string[] | null> = {
  timetable_config: ['timetable.read'],
  student_timetable: ['timetable.read'],
  student_attendance: ['attendance.students.read'],
  staff_attendance: ['attendance.staff.read'],
  attendance_history: ['attendance.read'],
  attendance_dashboard: ['attendance.read'],
  attendance_reports: ['attendance.read'],
  fee_dashboard: ['fees.read'],
  fee_heads: ['fees.read'],
  fee_structures: ['fees.read'],
  fee_assignment: ['fees.read'],
  student_fee_demands: ['fees.read'],
  fee_collection: ['fees.read', 'fees.payments.create'],
  fee_receipts: ['fees.read'],
  fee_outstanding: ['fees.read'],
  fee_ledger: ['fees.read'],
  fee_discounts: ['fees.read'],
  fee_waivers: ['fees.read'],
  fee_refunds: ['fees.read'],
  fee_reports: ['fees.read', 'fees.reports.export'],
  exam_dashboard: ['exams.read'],
  exam_master: ['exams.read'],
  exam_structure: ['exams.read'],
  exam_schedule: ['exams.read'],
  marks_entry: ['exams.read', 'exams.marks.read'],
  exam_results: ['exams.read', 'exams.results.read'],
  report_cards: ['exams.read', 'exams.results.read'],
  exam_reports: ['exams.read', 'exams.reports.export'],
  communication_dashboard: ['communication.read'],
  announcements_notices: ['communication.read'],
  compose_communication: ['communication.create'],
  communication_templates: ['communication.read', 'communication.templates.read'],
  communication_history: ['communication.read'],
  delivery_reports: ['communication.read', 'communication.reports.export'],
  communication_inbox: null,
  transport_dashboard: ['transport.vehicle.view'],
  vehicle_master: ['transport.vehicle.view'],
  driver_staff: ['transport.driver.view', 'users.view'],
  route_master: ['transport.route.view'],
  route_stops: ['transport.route_stops.view'],
  student_transport: ['transport.student_assignment.view'],
  daily_trips: ['transport.trip.view'],
  gps_tracking: ['transport.gps.view'],
  transport_reports: ['transport.reports.view'],
};

export function requiredModulePermissions(moduleKey: string): readonly string[] | null | undefined {
  return modulePermissions[moduleKey.replaceAll('-', '_')];
}

export function hasModuleAccess(moduleKey: string, hasPermission: (code: string) => boolean, isDemoMode = false): boolean {
  if (isDemoMode) return true;
  const required = requiredModulePermissions(moduleKey);
  return required === undefined || required === null || required.every(hasPermission);
}
