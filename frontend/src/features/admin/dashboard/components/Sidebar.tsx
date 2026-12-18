"use client";

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  CalendarDays,
  CarFront,
  User,
  Users,
  Newspaper,
  ShieldCheck,
  UserCheck,
  LogOut,
  Monitor,
  MessageCircle,
  X,
} from 'lucide-react';
import { ActiveTab } from '../types';
import { AdminUser, clearAdminSession, getAdminSession } from '@/lib/adminSession';
import { hasAdminPermission } from '@/lib/adminPermissions';
import { logoutAdmin } from '@/features/admin/login/auth.service';
import { navigateWithUnsavedChangesGuard } from '@/lib/unsavedChangesNavigation';

interface SidebarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  employeeCount: number | null;
  mediaCount: number | null;
  /** Registrations awaiting approval — drives the badge on "Phân quyền quản lý". */
  pendingUsersCount?: number;
  canViewMeetings?: boolean;
  canManageVehicles?: boolean;
  compact?: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  employeeCount,
  mediaCount,
  pendingUsersCount = 0,
  canViewMeetings = false,
  canManageVehicles = false,
  compact = false,
  onClose,
}) => {
  const router = useRouter();
  const [account, setAccount] = useState<AdminUser | null>(getAdminSession);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => setAccount(getAdminSession());
    sync();
    window.addEventListener("asia-admin-session", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("asia-admin-session", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!isAccountMenuOpen) return;

    const closeMenu = (event: MouseEvent) => {
      if (!accountMenuRef.current?.contains(event.target as Node)) {
        setIsAccountMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsAccountMenuOpen(false);
    };

    document.addEventListener('mousedown', closeMenu);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeMenu);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isAccountMenuOpen]);

  const handleLogout = () => {
    navigateWithUnsavedChangesGuard(() => { void logoutAdmin().then(() => {
      clearAdminSession();
      router.push('/admin/login');
    }, () => { window.alert("Không thể xác nhận đăng xuất với máy chủ. Vui lòng kiểm tra kết nối và thử lại."); }); });
  };

  const navItems = [
    {
      id: 'overview' as ActiveTab,
      label: 'Bảng điều khiển',
      icon: LayoutDashboard,
      badge: null,
      isPendingBadge: false,
    },
    {
      id: 'employees' as ActiveTab,
      label: 'Quản lý Nhân sự',
      icon: Users,
      badge: employeeCount,
      isPendingBadge: false,
    },
    {
      id: 'media' as ActiveTab,
      label: 'Quản lý Truyền thông',
      icon: Newspaper,
      badge: mediaCount,
      isPendingBadge: false,
    },
    ...(canViewMeetings ? [{
      id: 'meetings' as ActiveTab,
      label: 'Quản lý đặt phòng',
      icon: CalendarDays,
      badge: null,
      isPendingBadge: false,
    }] : []),
    ...(canManageVehicles ? [{
      id: 'vehicles' as ActiveTab,
      label: 'Quản lý đặt xe',
      icon: CarFront,
      badge: null,
      isPendingBadge: false,
    }] : []),
    {
      id: 'permissions' as ActiveTab,
      label: 'Phân quyền quản lý',
      icon: UserCheck,
      badge: pendingUsersCount > 0 ? pendingUsersCount : null,
      isPendingBadge: pendingUsersCount > 0,
    },
    {
      id: 'feedback' as ActiveTab,
      label: 'Đóng góp ý kiến',
      icon: MessageCircle,
      badge: null,
      isPendingBadge: false,
    },
  ];

  return (
    <aside id="admin-navigation" aria-label="Điều hướng quản trị" className={`h-full max-w-full ${compact ? 'w-48' : 'w-64'} bg-white text-slate-700 flex flex-col shrink-0 border-r border-slate-200 select-none`}>
      <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-3 lg:hidden">
        <span className="text-sm font-bold text-slate-800">Menu quản trị</span>
        <button type="button" onClick={onClose} aria-label="Đóng menu quản trị" className="grid h-10 w-10 place-items-center rounded-xl text-slate-600 hover:bg-slate-100"><X className="h-5 w-5" /></button>
      </div>
      {/* Brand Header — Asia F&B logo on the black canvas, gold-ringed */}
      <div className="hidden border-b border-white/[0.08] px-5 py-5">
        <div className="flex items-center gap-3.5">
          <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full bg-[#060806]">
            <Image
              src="/assets/images/asia-logo.webp"
              alt="Asia Food & Beverage co.ltd"
              fill
              sizes="48px"
              className="object-cover"
            />
          </div>
          <div className="min-w-0 overflow-hidden">
            <h1 className="truncate text-[15px] font-bold leading-tight tracking-[-0.01em] text-white">
              Asia F&B Beverage
            </h1>
            <p className="mt-1 flex items-center gap-1.5 truncate text-[11px] font-medium text-slate-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
              Admin Control Portal
            </p>
          </div>
        </div>

      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
{navItems.filter((item) => {
  // Managers granted "accounts:manage-users" reach the account list from this item (user accounts only).
  if (item.id === 'permissions') return hasAdminPermission(account, 'accounts:manage-users');
  if (item.id === 'feedback') return account?.role === 'Toàn quyền Admin';
  if (item.id === 'vehicles') return hasAdminPermission(account, 'vehicles:manage');
  if (item.id === 'media') return hasAdminPermission(account, 'media:view') || hasAdminPermission(account, 'media:trash');
  return hasAdminPermission(account, ({overview:'dashboard:view',employees:'employees:view',meetings:'meetings:view'} as const)[item.id as 'overview'|'employees'|'meetings']);
}).map((item) => {
          const Icon = item.icon;
          const isActive =
            activeTab === item.id ||
            (item.id === 'employees' && (activeTab === 'add-employee' || activeTab === 'edit-employee')) ||
            (item.id === 'media' && (activeTab === 'add-media' || activeTab === 'edit-media'));
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? 'bg-gradient-to-r from-[#0d5c0d] to-[#1a7a1a] text-white font-semibold shadow-sm shadow-[#1a7a1a]/40'
                  : 'text-slate-700 hover:text-emerald-700 hover:bg-emerald-50'
              }`}
              >
              <div className="flex items-center gap-3">
                <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                  <Icon className={`h-4 w-4 ${isActive ? 'text-white' : item.isPendingBadge ? 'text-[#f5c800]' : 'text-slate-500'}`} />
                  {item.isPendingBadge && (
                    <span
                      className="absolute -right-1.5 -top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-rose-500"
                      title={`${item.badge} tài khoản chờ duyệt`}
                    />
                  )}
                </span>
                <span>{item.label}</span>
              </div>

              {item.badge !== null && !item.isPendingBadge && (
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                    item.isPendingBadge
                      ? 'bg-[#f5c800] text-[#1a1a1a] animate-pulse'
                      : isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                  title={item.isPendingBadge ? `${item.badge} tài khoản chờ duyệt` : undefined}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
        {!hasAdminPermission(account, 'employees:view') && hasAdminPermission(account, 'employees:trash') && <Link href="/admin/employees/trash" className="flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium hover:bg-emerald-50"><Users className="h-4 w-4" />Thùng rác nhân viên</Link>}
        {!hasAdminPermission(account, 'employees:view') && hasAdminPermission(account, 'employees:create') && <Link href="/admin/employees/new" className="flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium hover:bg-emerald-50"><Users className="h-4 w-4" />Thêm nhân viên</Link>}
        {!hasAdminPermission(account, 'media:view') && hasAdminPermission(account, 'media:create') && <Link href="/admin/media/new" className="flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium hover:bg-emerald-50"><Newspaper className="h-4 w-4" />Thêm bài viết</Link>}
      </nav>

      <p className="shrink-0 px-7 pb-1 pt-3 text-[10px] font-bold uppercase tracking-wide text-slate-700">
        Support
      </p>

      {/* Footer account actions and profile */}
      <div className="mt-2 shrink-0 border-t border-slate-200 px-4 pb-4 pt-3">
        <div className="space-y-1">
          <button type="button" onClick={() => onTabChange('sessions')} className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-all ${activeTab === 'sessions' ? 'bg-gradient-to-r from-[#0d5c0d] to-[#1a7a1a] text-white font-semibold shadow-sm' : 'text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'}`}>
            <Monitor className="h-4 w-4" />Phiên đăng nhập
          </button>
          <button
            type="button"
            onClick={() => onTabChange('account')}
            className={`group flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-all ${
              activeTab === 'account' ? 'bg-gradient-to-r from-[#0d5c0d] to-[#1a7a1a] text-white font-semibold shadow-sm shadow-[#1a7a1a]/40' : 'text-slate-700 hover:text-emerald-700 hover:bg-emerald-50'
            }`}
          >
            <User className={`h-4 w-4 ${activeTab === 'account' ? 'text-white' : 'text-slate-500'}`} />
            Thông tin tài khoản
          </button>
        </div>

        <div ref={accountMenuRef} className="relative mt-3 hidden">
          <button
            type="button"
            onClick={() => setIsAccountMenuOpen((open) => !open)}
            aria-haspopup="menu"
            aria-expanded={isAccountMenuOpen}
            className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-all duration-200 hover:bg-emerald-500/[0.12] hover:shadow-[0_0_14px_rgba(34,197,94,0.24)] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
          >
            <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full bg-[#060806]">
              <Image
                src="/assets/images/asia-logo.webp"
                alt="Asia F&B Beverage"
                fill
                sizes="36px"
                className="object-cover"
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold text-white">{account?.fullName ?? 'admin'}</span>
              <span className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-[#4ade80]">
                <ShieldCheck className="h-3 w-3 shrink-0" /> {account?.role ?? 'Toàn quyền Admin'}
              </span>
            </span>
          </button>

          {isAccountMenuOpen && (
            <div
              role="menu"
              className="absolute bottom-full left-0 z-50 mb-2 w-full rounded-xl border border-white/10 bg-[#0c100c] p-2 shadow-[0_18px_45px_rgba(0,0,0,0.35)]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-rose-400 transition-colors hover:bg-rose-500/10 hover:text-rose-300"
              >
                <LogOut className="h-4 w-4" />
                Đăng xuất
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
