'use client';

import React, { useState } from 'react';
import { User, LeaveBalance, LeaveRequest, Holiday } from '@/lib/types';
import EmployeeDashboard from './EmployeeDashboard';
import { checkTechnicianOverlap } from '@/lib/date-utils';
import {
  FileSpreadsheet,
  Calendar,
  CheckCircle2,
  XCircle,
  Download,
  Plus,
  Users,
  Clock,
  Sparkles,
  ShieldAlert,
  Info,
  Check,
  X,
  ShieldCheck,
  AlertTriangle,
  Bell,
  BarChart3,
} from 'lucide-react';
import LeaveAnalytics from './LeaveAnalytics';
import LeaveHistory from './LeaveHistory';
import PayrollMonthDownload from './PayrollMonthDownload';
import RemindDirectorsButton from './RemindDirectorsButton';

interface AdminDashboardProps {
  currentAdmin: User;
  balance: LeaveBalance | null;
  leaves: LeaveRequest[];
  allLeaves: LeaveRequest[];
  employees: Array<User & { balance?: LeaveBalance | null }>;
  holidays: Holiday[];
  onRefreshData: () => void;
  onOpenNotifications?: () => void;
  activeTab: AdminTab;
}

export type AdminTab = 'LEAVE_APPROVALS' | 'HISTORY' | 'ANALYTICS' | 'HOLIDAYS_PAYROLL' | 'PERSONAL';

export default function AdminDashboard({
  currentAdmin,
  balance,
  leaves,
  allLeaves,
  employees,
  holidays,
  onRefreshData,
  onOpenNotifications,
  activeTab,
}: AdminDashboardProps) {

  // Add Holiday modal for Admin
  const [addHolidayOpen, setAddHolidayOpen] = useState(false);
  const [holidayForm, setHolidayForm] = useState({ name: '', date: '', is_optional: false });
  const [holidayLoading, setHolidayLoading] = useState(false);



  const pendingLeaves = allLeaves.filter((l) => l.status === 'PENDING');
  const approvedLeaves = allLeaves.filter((l) => l.status === 'APPROVED');
  const rejectedLeaves = allLeaves.filter((l) => l.status === 'REJECTED');

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    setHolidayLoading(true);
    try {
      const res = await fetch('/api/holidays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...holidayForm,
          caller_id: currentAdmin.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to add holiday');
      } else {
        setAddHolidayOpen(false);
        setHolidayForm({ name: '', date: '', is_optional: false });
        onRefreshData();
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setHolidayLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* TAB 1: LEAVE REQUESTS & APPROVALS */}
      {activeTab === 'LEAVE_APPROVALS' && (
        <div className="space-y-6">
          {/* Real-time Notification & Approval Alert Card */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-50 via-indigo-50 to-purple-50 border border-sky-200 shadow-sm flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-sky-600 text-white shadow-sm flex-shrink-0">
                <Bell className="w-5 h-5" />
              </div>
              <div className="text-xs text-slate-700 space-y-1 min-w-0">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2 flex-wrap">
                  Real-Time Notification & Approval Engine
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                    Live Sync Enabled
                  </span>
                </h4>
                <p>
                  When anyone submits a leave request, or when a Director decides, instantaneous notifications are synchronized to:
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[11px] text-slate-800">
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200">1. Applicant Employee</span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200">2. Manav Shah (Director)</span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200">3. Neer Savla (Director)</span>
                  <span className="px-2 py-0.5 rounded bg-purple-100 border border-purple-300 text-purple-900 font-bold">4. Payal Kadam (Admin)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Pending Leave Requests Queue */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2 flex-wrap">
                  <Clock className="w-4 h-4 text-amber-500" />
                  Waiting for Director approval
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                    {pendingLeaves.length} Awaiting Decision
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Only the Directors can approve or reject leave. Use “Remind Directors” to send them an in-app and push reminder (once an hour per request).
                </p>
              </div>
            </div>

            {pendingLeaves.length === 0 ? (
              <div className="p-10 text-center text-slate-400 text-xs">
                <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-400 mb-2 opacity-80" />
                <p className="font-bold text-slate-700 text-sm">All caught up!</p>
                <p className="mt-1">No leave requests are waiting for the Directors.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingLeaves.map((leave) => {
                  const overlap = checkTechnicianOverlap(
                    leave.employee_id,
                    leave.start_date,
                    leave.end_date,
                    allLeaves,
                    leave.id
                  );

                  return (
                    <div
                      key={leave.id}
                      className={`p-4 sm:p-5 transition-colors ${
                        overlap.hasOverlap ? 'bg-rose-50/40' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-2 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900 text-sm">
                              {leave.employee_name}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-slate-100 text-slate-700">
                              {leave.employee_id}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-100 text-purple-800">
                              {leave.designation}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-sky-100 text-sky-800">
                              {leave.leave_type} LEAVE
                            </span>
                            {leave.is_same_day ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500 text-white animate-pulse">
                                SAME-DAY URGENT
                              </span>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 flex-wrap">
                            <div className="flex items-center gap-1.5 font-mono">
                              <Calendar className="w-3.5 h-3.5 text-purple-600" />
                              <span>{leave.start_date} to {leave.end_date}</span>
                            </div>
                            <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                              {leave.total_days} Day(s) Total
                            </span>
                            <span className="text-slate-400">
                              Applied on {new Date(leave.created_at).toLocaleDateString()}
                            </span>
                          </div>

                          <p className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-200/80 italic">
                            &ldquo;{leave.reason}&rdquo;
                          </p>

                          {overlap.hasOverlap && (
                            <div className="p-2.5 rounded-xl bg-rose-100 border border-rose-300 text-xs text-rose-900 flex items-center gap-2">
                              <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                              <span className="font-bold">{overlap.message}</span>
                            </div>
                          )}
                        </div>

                        {/* Directors decide; Admin can only remind them */}
                        <RemindDirectorsButton
                          leaveId={leave.id}
                          callerId={currentAdmin.id}
                          className="w-full lg:w-auto lg:self-center flex-shrink-0"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>
      )}

      {/* ANALYTICS */}
      {activeTab === 'ANALYTICS' && (
        <LeaveAnalytics leaves={allLeaves} employees={employees} holidays={holidays} />
      )}

      {/* LEAVE HISTORY */}
      {activeTab === 'HISTORY' && <LeaveHistory leaves={allLeaves} employees={employees} />}

      {/* TAB 3: HOLIDAYS & PAYROLL EXPORT */}
      {activeTab === 'HOLIDAYS_PAYROLL' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Payroll Export Card */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-xl bg-purple-100 text-purple-700">
                <FileSpreadsheet className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">Monthly Attendance CSV Export</h3>
                <p className="text-xs text-slate-500">
                  Export attendance, allocated/used leave breakdown, and LOP for salary calculations.
                </p>
              </div>
            </div>

            <div className="p-4 bg-purple-50/50 rounded-xl border border-purple-200 text-xs text-purple-900 space-y-1.5">
              <p>• Used by Admin for monthly payroll dispatch.</p>
              <p>• Automatically includes all active Nirmaan WaterTech employees.</p>
              <p>• Calculates Loss of Pay (LOP) deductions automatically.</p>
            </div>

            <PayrollMonthDownload buttonClassName="bg-desk-teal hover:bg-desk-tealDark shadow-md" />
          </div>

          {/* Holiday Manager */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-bold text-base text-slate-900">Company Public Holidays</h3>
                <p className="text-xs text-slate-500">Maintained by Admin for automated smart day deduction.</p>
              </div>
              <button
                onClick={() => setAddHolidayOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-desk-teal hover:bg-desk-tealDark text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap flex-shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Add Holiday
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {holidays.map((h) => (
                <div
                  key={h.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <Calendar className="w-4 h-4 text-purple-600" />
                    <div>
                      <p className="font-bold text-slate-800">{h.name}</p>
                      <p className="text-[11px] text-slate-500">{h.date}</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                    Paid Holiday
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PERSONAL LEAVE */}
      {activeTab === 'PERSONAL' && (
        <EmployeeDashboard
          currentUser={currentAdmin}
          balance={balance}
          leaves={leaves}
          allActiveLeaves={allLeaves.filter((l) => l.status === 'APPROVED' || l.status === 'PENDING')}
          holidays={holidays}
          onRefreshData={onRefreshData}
        />
      )}

      {/* Modal: Add Holiday */}
      {addHolidayOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="modal-panel bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-5 sm:p-6 shadow-2xl">
            <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-purple-600" /> Add Public Holiday
            </h3>

            <form onSubmit={handleAddHoliday} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700">Holiday Name</label>
                <input
                  type="text"
                  required
                  value={holidayForm.name}
                  onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })}
                  placeholder="e.g. Diwali (New Year)"
                  className="w-full mt-1 p-2 rounded-lg border border-slate-300 outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700">Date</label>
                <input
                  type="date"
                  required
                  value={holidayForm.date}
                  onChange={(e) => setHolidayForm({ ...holidayForm, date: e.target.value })}
                  className="w-full mt-1 p-2 rounded-lg border border-slate-300 outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddHolidayOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={holidayLoading}
                  className="px-4 py-1.5 rounded-lg bg-desk-teal text-white font-bold"
                >
                  Save Holiday
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


    </div>
  );
}
