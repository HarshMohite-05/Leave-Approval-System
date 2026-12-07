'use client';

import React, { useState, useEffect, useCallback } from 'react';
import AppShell, { NavItem } from '@/components/AppShell';
import LoginForm from '@/components/LoginForm';
import DirectorDashboard, { DirectorTab } from '@/components/DirectorDashboard';
import AdminDashboard, { AdminTab } from '@/components/AdminDashboard';
import EmployeeDashboard, { EmployeeView } from '@/components/EmployeeDashboard';
import DirectorNotificationDrawer from '@/components/DirectorNotificationDrawer';
import DailyDigestModal from '@/components/DailyDigestModal';
import WorkforceOverview from '@/components/overview/WorkforceOverview';
import EmployeeOverview from '@/components/overview/EmployeeOverview';
import TeamCalendarPage from '@/components/overview/TeamCalendarPage';
import { User, LeaveBalance, LeaveRequest, Holiday } from '@/lib/types';
import { addMonths, format, startOfMonth } from 'date-fns';
import {
  RefreshCw,
  Home as HomeIcon,
  CalendarCheck2,
  Clock,
  CalendarDays,
  Download,
  BarChart3,
  Users,
  UserCircle,
  PartyPopper,
  PlusCircle,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import { syncPushSubscription } from '@/lib/push-client';

export default function Home() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentBalance, setCurrentBalance] = useState<LeaveBalance | null>(null);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [employees, setEmployees] = useState<Array<User & { balance?: LeaveBalance | null }>>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);

  // Modals
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [digestModalOpen, setDigestModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<string>('');
  const [applySignal, setApplySignal] = useState(0);
  const [month, setMonth] = useState<Date>(() => startOfMonth(new Date()));
  const [dbStatus, setDbStatus] = useState<{ isPersistent: boolean; mode: string } | null>(null);

  // Load all system data
  const refreshAllData = useCallback(async () => {
    try {
      // 1. Fetch leaves
      const leavesRes = await fetch('/api/leaves', { cache: 'no-store' });
      const leavesData = await leavesRes.json();
      if (leavesData.leaves) {
        setLeaves(leavesData.leaves);
      }
      if (leavesData.dbStatus) {
        setDbStatus(leavesData.dbStatus);
      }

      // 2. Fetch employees & balances
      const empRes = await fetch('/api/employees', { cache: 'no-store' });
      const empData = await empRes.json();
      if (empData.employees) {
        setEmployees(empData.employees);
      }

      // 3. Fetch holidays
      const holRes = await fetch('/api/holidays', { cache: 'no-store' });
      const holData = await holRes.json();
      if (holData.holidays) {
        setHolidays(holData.holidays);
      }

      // 4. Fetch notification count
      const notifRes = await fetch('/api/notifications', { cache: 'no-store' });
      const notifData = await notifRes.json();
      setUnreadNotificationsCount(notifData.unreadCount || 0);

      // 5. Refresh current user's balance
      if (currentUser) {
        const userRes = await fetch(`/api/auth/me?user_id=${currentUser.id}`, { cache: 'no-store' });
        const userData = await userRes.json();
        if (userData.balance) {
          setCurrentBalance(userData.balance);
        }
      }
    } catch (err) {
      console.error('Failed to load application data:', err);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  // Initial load: Check for existing session in localStorage
  useEffect(() => {
    const savedUser = localStorage.getItem('nirmaan_current_user');
    if (savedUser) {
      try {
        const parsed = JSON.parse(savedUser);
        setCurrentUser(parsed);
      } catch {
        localStorage.removeItem('nirmaan_current_user');
        setCurrentUser(null);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (currentUser) {
      refreshAllData();
    }
  }, [currentUser, refreshAllData]);

  // Re-link this device's push subscription to whoever is logged in
  useEffect(() => {
    if (currentUser) syncPushSubscription(currentUser.id);
  }, [currentUser]);

  // Live updates: poll every 15s and refresh when the tab regains focus
  useEffect(() => {
    if (!currentUser) return;
    const interval = setInterval(refreshAllData, 15000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshAllData();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [currentUser, refreshAllData]);

  const handleLogout = () => {
    localStorage.removeItem('nirmaan_current_user');
    setCurrentUser(null);
    setCurrentBalance(null);
    setActiveView('');
  };

  if (loading && !currentUser) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center text-white">
        <RefreshCw className="w-8 h-8 animate-spin text-sky-400 mb-3" />
        <p className="text-sm font-semibold tracking-wide">Initializing Nirmaan WaterTech Portal...</p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginForm
        onLoginSuccess={(user, balance) => {
          setCurrentUser(user);
          setCurrentBalance(balance);
          localStorage.setItem('nirmaan_current_user', JSON.stringify(user));
        }}
      />
    );
  }

  // Filter leaves for individual employees (Mahesh, Ritesh, Shubham)
  const myLeaves = leaves.filter((l) => l.user_id === currentUser.id || l.employee_id === currentUser.employee_id);
  const pendingCount = leaves.filter((l) => l.status === 'PENDING').length;
  const myPendingCount = myLeaves.filter((l) => l.status === 'PENDING').length;
  const activeLeaves = leaves.filter((l) => l.status === 'APPROVED' || l.status === 'PENDING');

  // Sidebar navigation per role — main items follow the LeaveDesk layout, extras sit below a divider
  const role = currentUser.role;
  const navItems: NavItem[] =
    role === 'DIRECTOR'
      ? [
          { id: 'OVERVIEW', label: 'Overview', icon: HomeIcon, section: 'main' },
          { id: 'INBOX', label: 'Leave requests', icon: CalendarCheck2, badge: pendingCount, section: 'main' },
          { id: 'HISTORY', label: 'Leave history', icon: Clock, section: 'main' },
          { id: 'ATTENDANCE', label: 'Team calendar', icon: CalendarDays, section: 'main' },
          { id: 'PAYROLL_HOLIDAYS', label: 'Payroll export', icon: Download, section: 'main' },
          { id: 'ANALYTICS', label: 'Analytics', icon: BarChart3, section: 'more' },
          { id: 'ROSTER', label: 'Employees', icon: Users, section: 'more' },
        ]
      : role === 'ADMIN'
      ? [
          { id: 'OVERVIEW', label: 'Overview', icon: HomeIcon, section: 'main' },
          { id: 'LEAVE_APPROVALS', label: 'Leave requests', icon: CalendarCheck2, badge: pendingCount, section: 'main' },
          { id: 'HISTORY', label: 'Leave history', icon: Clock, section: 'main' },
          { id: 'CALENDAR', label: 'Team calendar', icon: CalendarDays, section: 'main' },
          { id: 'HOLIDAYS_PAYROLL', label: 'Payroll export', icon: Download, section: 'main' },
          { id: 'ANALYTICS', label: 'Analytics', icon: BarChart3, section: 'more' },
          { id: 'PERSONAL', label: 'My leave', icon: UserCircle, section: 'more' },
        ]
      : [
          { id: 'OVERVIEW', label: 'Overview', icon: HomeIcon, section: 'main' },
          { id: 'HISTORY', label: 'My requests', icon: Clock, badge: myPendingCount, section: 'main' },
          { id: 'HOLIDAYS', label: 'Holidays', icon: PartyPopper, section: 'main' },
        ];

  const view = navItems.some((n) => n.id === activeView) ? activeView : navItems[0].id;
  const current = navItems.find((n) => n.id === view)!;
  const navigate = (id: string) => {
    setActiveView(id);
    window.scrollTo({ top: 0 });
  };

  const TITLES: Record<string, string> = {
    OVERVIEW: role === 'EMPLOYEE' ? 'My overview' : 'Workforce overview',
  };
  const SUBTITLES: Record<string, string> = {
    INBOX: 'Review and decide leave requests from your team',
    LEAVE_APPROVALS: 'See who has applied for leave and remind the Directors to decide',
    ANALYTICS: 'Absence trends, patterns and capacity outlook',
    ATTENDANCE: 'Decide pending leave, spot cover gaps, and reach anyone who is away',
    CALENDAR: 'Decide pending leave, spot cover gaps, and reach anyone who is away',
    ROSTER: 'Add, edit and remove employees',
    PAYROLL_HOLIDAYS: 'Company holidays and monthly payroll export',
    HOLIDAYS_PAYROLL: 'Company holidays and monthly payroll export',
    PERSONAL: 'Your own balances and leave requests',
    HISTORY:
      role === 'EMPLOYEE'
        ? 'Track the status of your leave requests'
        : 'Every leave request, filterable by employee, status, type and period',
    HOLIDAYS: 'Upcoming company holidays',
  };

  // Month picker (prev / month list / next) for month-based pages
  const monthOptions = Array.from({ length: 19 }, (_, i) => addMonths(startOfMonth(new Date()), i - 12));
  const monthPicker = (
    <div className="flex items-center gap-2">
      <button
        onClick={() => setMonth((m) => addMonths(m, -1))}
        aria-label="Previous month"
        className="h-11 w-11 flex items-center justify-center rounded-xl border border-desk-line bg-white text-desk-ink hover:bg-desk-sand"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <div className="relative">
        <select
          value={format(month, 'yyyy-MM')}
          onChange={(e) => setMonth(startOfMonth(new Date(e.target.value + '-01T00:00:00')))}
          aria-label="Month"
          className="appearance-none h-11 pl-4 pr-10 rounded-xl border border-desk-line bg-white text-base sm:text-lg font-semibold text-desk-ink focus:outline-none focus:ring-2 focus:ring-desk-teal/40"
        >
          {!monthOptions.some((m) => format(m, 'yyyy-MM') === format(month, 'yyyy-MM')) && (
            <option value={format(month, 'yyyy-MM')}>{format(month, 'MMMM yyyy')}</option>
          )}
          {monthOptions.map((m) => (
            <option key={m.toISOString()} value={format(m, 'yyyy-MM')}>
              {format(m, 'MMMM yyyy')}
            </option>
          ))}
        </select>
        <ChevronDown className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-desk-ink" />
      </div>
      <button
        onClick={() => setMonth((m) => addMonths(m, 1))}
        aria-label="Next month"
        className="h-11 w-11 flex items-center justify-center rounded-xl border border-desk-line bg-white text-desk-ink hover:bg-desk-sand"
      >
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  );

  const monthViews = ['OVERVIEW']; // the team calendar has its own month switcher
  const headerActions = monthViews.includes(view) ? (
    monthPicker
  ) : role === 'EMPLOYEE' ? (
    <button
      onClick={() => setApplySignal((n) => n + 1)}
      className="h-11 flex items-center gap-1.5 px-4 rounded-xl bg-desk-teal hover:bg-desk-tealDark text-white text-sm font-semibold transition-colors"
      title="Apply for leave"
    >
      <PlusCircle className="w-4 h-4" />
      <span className="hidden sm:inline">Apply for leave</span>
    </button>
  ) : null;

  const renderBody = () => {
    if (role === 'DIRECTOR' || role === 'ADMIN') {
      if (view === 'OVERVIEW') {
        return (
          <WorkforceOverview
            currentUser={currentUser}
            balance={currentBalance}
            month={month}
            leaves={leaves}
            employees={employees}
            holidays={holidays}
            links={
              role === 'DIRECTOR'
                ? { requests: 'INBOX', roster: 'ROSTER', onLeave: 'ATTENDANCE', payroll: 'PAYROLL_HOLIDAYS' }
                : { requests: 'LEAVE_APPROVALS', roster: 'CALENDAR', onLeave: 'CALENDAR', payroll: 'HOLIDAYS_PAYROLL' }
            }
            onNavigate={navigate}
            onRefreshData={refreshAllData}
            onMonthChange={setMonth}
          />
        );
      }
      if (view === 'CALENDAR' || view === 'ATTENDANCE') {
        return (
          <TeamCalendarPage
            currentUser={currentUser}
            month={month}
            onMonthChange={setMonth}
            leaves={leaves}
            employees={employees}
            holidays={holidays}
            onRefreshData={refreshAllData}
          />
        );
      }
      if (role === 'ADMIN' && view === 'PERSONAL') {
        return (
          <div className="space-y-5">
            <EmployeeOverview
              currentUser={currentUser}
              balance={currentBalance}
              month={month}
              myLeaves={myLeaves}
              allActiveLeaves={activeLeaves}
              holidays={holidays}
              showApply={false}
              onOpenRequests={() => navigate('PERSONAL')}
              onRefreshData={refreshAllData}
            />
            <EmployeeDashboard
              currentUser={currentUser}
              balance={currentBalance}
              leaves={myLeaves}
              allActiveLeaves={activeLeaves}
              holidays={holidays}
              onRefreshData={refreshAllData}
              view="HISTORY"
            />
          </div>
        );
      }
    }

    if (role === 'DIRECTOR') {
      return (
        <div className="space-y-5">
          <DirectorDashboard
            currentDirector={currentUser}
            leaves={leaves}
            employees={employees}
            holidays={holidays}
            onRefreshData={refreshAllData}
            onOpenDigest={() => setDigestModalOpen(true)}
            activeTab={view as DirectorTab}
          />
        </div>
      );
    }
    if (role === 'ADMIN') {
      return (
        <AdminDashboard
          currentAdmin={currentUser}
          balance={currentBalance}
          leaves={myLeaves}
          allLeaves={leaves}
          employees={employees}
          holidays={holidays}
          onRefreshData={refreshAllData}
          onOpenNotifications={() => setDrawerOpen(true)}
          activeTab={view as AdminTab}
        />
      );
    }
    if (view === 'OVERVIEW') {
      return (
        <EmployeeOverview
          currentUser={currentUser}
          balance={currentBalance}
          month={month}
          myLeaves={myLeaves}
          allActiveLeaves={activeLeaves}
          holidays={holidays}
          onOpenRequests={() => navigate('HISTORY')}
          onRefreshData={refreshAllData}
        />
      );
    }
    return (
      <EmployeeDashboard
        currentUser={currentUser}
        balance={currentBalance}
        leaves={myLeaves}
        allActiveLeaves={activeLeaves}
        holidays={holidays}
        onRefreshData={refreshAllData}
        view={view as EmployeeView}
        applySignal={applySignal}
      />
    );
  };

  return (
    <>
      <AppShell
        currentUser={currentUser}
        navItems={navItems}
        activeView={view}
        onNavigate={navigate}
        title={TITLES[view] || current.label}
        subtitle={SUBTITLES[view]}
        headerActions={headerActions}
        unreadCount={unreadNotificationsCount}
        onOpenNotifications={() => setDrawerOpen(true)}
        onOpenDigest={role === 'EMPLOYEE' ? undefined : () => setDigestModalOpen(true)}
        onLogout={handleLogout}
      >
        {loading ? (
          <div className="py-24 text-center text-slate-500">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto text-desk-teal mb-3" />
            <p className="text-sm font-semibold">Loading LeaveDesk…</p>
          </div>
        ) : (
          renderBody()
        )}
      </AppShell>

      {/* Live Director & Admin Notification Engine Drawer */}
      <DirectorNotificationDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        targetUserId={role === 'DIRECTOR' || role === 'ADMIN' ? undefined : currentUser.employee_id}
        onReviewLeave={() => {
          setDrawerOpen(false);
          if (role === 'DIRECTOR') navigate('INBOX');
          if (role === 'ADMIN') navigate('LEAVE_APPROVALS');
          refreshAllData();
        }}
      />

      {/* 9:00 AM Director Daily Digest Modal */}
      <DailyDigestModal
        isOpen={digestModalOpen}
        onClose={() => setDigestModalOpen(false)}
        onActionClick={() => {
          setDigestModalOpen(false);
          if (role === 'DIRECTOR') navigate('INBOX');
          if (role === 'ADMIN') navigate('LEAVE_APPROVALS');
          refreshAllData();
        }}
      />
    </>
  );
}
