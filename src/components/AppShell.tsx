'use client';

import React, { useEffect, useRef, useState } from 'react';
import { User } from '@/lib/types';
import PushNotificationButton from './PushNotificationButton';
import { CalendarCheck, Bell, SunMedium, LogOut, Menu, X, ChevronDown, LucideIcon } from 'lucide-react';

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  section?: string;
}

interface AppShellProps {
  currentUser: User;
  navItems: NavItem[];
  activeView: string;
  onNavigate: (id: string) => void;
  title: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  unreadCount: number;
  onOpenNotifications: () => void;
  onOpenDigest?: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const ROLE_LABEL: Record<string, string> = { DIRECTOR: 'Director', ADMIN: 'Admin', EMPLOYEE: 'Employee' };

export default function AppShell({
  currentUser,
  navItems,
  activeView,
  onNavigate,
  title,
  subtitle,
  headerActions,
  unreadCount,
  onOpenNotifications,
  onOpenDigest,
  onLogout,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  // Close the profile menu on outside click
  useEffect(() => {
    if (!profileOpen) return;
    const onClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [profileOpen]);

  const initials = currentUser.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const sidebar = (
    <div className="flex flex-col h-full bg-gradient-to-b from-desk-navy to-desk-navy2 text-slate-200">
      {/* Brand */}
      <div className="h-20 flex items-center gap-3 px-6 flex-shrink-0">
        <CalendarCheck className="w-8 h-8 text-white" strokeWidth={1.75} />
        <div className="min-w-0">
          <p className="text-2xl font-bold text-white tracking-tight leading-none">LeaveDesk</p>
          <p className="text-[10px] text-blue-200 font-medium mt-1">Nirmaan WaterTech</p>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="ml-auto lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          aria-label="Close menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-2" aria-label="Main">
        <ul className="space-y-1">
          {navItems.map((item, idx) => {
            const active = item.id === activeView;
            const Icon = item.icon;
            const newSection = idx > 0 && item.section !== navItems[idx - 1].section;
            return (
              <li key={item.id} className={newSection ? 'pt-3 mt-3 border-t border-white/10' : ''}>
                <button
                  onClick={() => {
                    onNavigate(item.id);
                    setMobileOpen(false);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl text-[15px] font-medium transition-colors ${
                    active ? 'bg-white text-desk-navy shadow-sm font-semibold' : 'text-blue-100/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-5 h-5 flex-shrink-0" strokeWidth={1.75} />
                  <span className="truncate">{item.label}</span>
                  {item.badge ? (
                    <span className="ml-auto min-w-[22px] h-[22px] px-1.5 rounded-full bg-desk-amber text-desk-ink text-[11px] font-bold flex items-center justify-center">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Profile */}
      <div ref={profileRef} className="relative border-t border-white/10 mx-3 py-4 flex-shrink-0 safe-bottom">
        {profileOpen && (
          <div className="absolute bottom-full left-0 right-0 mb-2 rounded-2xl bg-white text-slate-800 shadow-2xl border border-desk-line p-2 space-y-1 z-10">
            <div className="px-3 py-2">
              <p className="text-sm font-bold text-desk-ink">{currentUser.name}</p>
              <p className="text-xs text-slate-500">
                {currentUser.designation} · {currentUser.employee_id}
              </p>
            </div>
            {onOpenDigest && (
              <button
                onClick={() => {
                  setProfileOpen(false);
                  onOpenDigest();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm hover:bg-desk-sand"
              >
                <SunMedium className="w-4 h-4 text-desk-amber" /> 9 AM digest
              </button>
            )}
            <div className="px-3 py-1.5">
              <PushNotificationButton userId={currentUser.id} userName={currentUser.name} />
            </div>
            <button
              onClick={onLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-rose-700 hover:bg-rose-50"
            >
              <LogOut className="w-4 h-4" /> Log out
            </button>
          </div>
        )}
        <button
          onClick={() => setProfileOpen((v) => !v)}
          aria-expanded={profileOpen}
          className="w-full flex items-center gap-3 px-2 py-1.5 rounded-xl hover:bg-white/5 transition-colors"
        >
          <div className={`w-12 h-12 rounded-full ${currentUser.avatar_color || 'bg-slate-600'} text-white font-bold flex items-center justify-center ring-2 ring-white/20`}>
            {initials}
          </div>
          <div className="min-w-0 flex-1 text-left">
            <p className="text-base font-medium text-white leading-tight">{ROLE_LABEL[currentUser.role] || currentUser.role}</p>
            <p className="text-[11px] text-slate-400 truncate">{currentUser.name}</p>
          </div>
          <ChevronDown className={`w-5 h-5 text-slate-300 transition-transform ${profileOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-desk-cream">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-64 z-30">{sidebar}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl safe-top">{sidebar}</aside>
        </div>
      )}

      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* Mobile top strip */}
        <div className="lg:hidden sticky top-0 z-20 bg-desk-navy text-white safe-top">
          <div className="h-14 px-4 flex items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="p-2 -ml-2 rounded-lg hover:bg-white/10" aria-label="Open menu">
              <Menu className="w-5 h-5" />
            </button>
            <CalendarCheck className="w-5 h-5" />
            <span className="font-bold">LeaveDesk</span>
            <button
              onClick={onOpenNotifications}
              aria-label="Notifications"
              className="ml-auto relative p-2 rounded-lg hover:bg-white/10"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-[9px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          </div>
        </div>

        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
          {/* Page header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 sm:mb-6">
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-4xl font-extrabold text-desk-ink tracking-tight">{title}</h1>
              {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {headerActions}
              <button
                onClick={onOpenNotifications}
                title="Notifications"
                aria-label="Notifications"
                className="hidden lg:flex relative h-11 w-11 items-center justify-center rounded-xl border border-desk-line bg-white text-slate-700 hover:bg-desk-sand transition-colors"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {children}
        </main>

        <footer className="text-slate-400 py-4 px-4 sm:px-6 lg:px-8 text-[11px] flex flex-col sm:flex-row items-center justify-between gap-1 safe-bottom">
          <p>&copy; {new Date().getFullYear()} Nirmaan WaterTech Private Limited</p>
          <p>Mumbai & Ahmedabad Facilities</p>
        </footer>
      </div>
    </div>
  );
}
