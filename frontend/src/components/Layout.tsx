import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, FileText, Package, BookOpen, Image as ImageIcon,
  Palette, Search as SearchIcon, Settings, Bell, LogOut, Menu, X,
  ChevronRight, Globe, ShieldCheck, ExternalLink, Home, Info, Mail, PlusCircle, Share2, History,
  CheckSquare, Layers, Inbox, UserCog
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useUnsavedGuard } from '../context/UnsavedGuardContext';
import { apiRequest } from '../api/client';
import { PageSummary } from '../types';

const DEFAULT_ICON_MAP: Record<string, any> = {
  home: Home,
  about: Info,
  products: Package,
  blog: BookOpen,
  contact: Mail,
};

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { requestNavigation } = useUnsavedGuard();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [summaryInfo, setSummaryInfo] = useState<{
    draftContent: number;
    lastBackup: string | null;
    newInquiries: number;
    totalInquiries: number;
    recentInquiries: any[];
  } | null>(null);
  const [navPages, setNavPages] = useState<PageSummary[]>([]);

  const loadHeaderSummary = () => {
    apiRequest('/api/dashboard')
      .then((d) => {
        setSummaryInfo({
          draftContent: d.stats?.draftContent || 0,
          lastBackup: d.backupStatus?.lastBackup?.created_at || null,
          newInquiries: d.stats?.newInquiries || 0,
          totalInquiries: d.stats?.totalInquiries || 0,
          recentInquiries: d.recentInquiries || [],
        });
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadHeaderSummary();
    apiRequest<{ pages: PageSummary[] }>('/api/pages')
      .then((res) => setNavPages(res.pages || []))
      .catch(() => {});
  }, [location.pathname]);

  useEffect(() => {
    const onUpdated = () => loadHeaderSummary();
    window.addEventListener('vi-inquiries-updated', onUpdated);
    const timer = setInterval(loadHeaderSummary, 15000);
    return () => {
      window.removeEventListener('vi-inquiries-updated', onUpdated);
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      apiRequest<{ results: any[] }>(`/api/dashboard/search?q=${encodeURIComponent(q)}`)
        .then((res) => setSearchResults(res.results))
        .catch(() => setSearchResults([]));
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const isActive = (path: string) => location.pathname === path;

  const handleGuardedLink = (to: string, e: React.MouseEvent) => {
    if (location.pathname !== to) {
      e.preventDefault();
      requestNavigation(() => {
        setSidebarOpen(false);
        navigate(to);
      });
    } else {
      setSidebarOpen(false);
    }
  };

  const NavItem = ({ to, icon: Icon, label }: { to: string; icon: any; label: string }) => (
    <Link
      to={to}
      onClick={(e) => handleGuardedLink(to, e)}
      className={`flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition ${
        isActive(to)
          ? 'bg-sky-50 text-sky-700 font-semibold shadow-2xs'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      <Icon className={`h-4 w-4 shrink-0 ${isActive(to) ? 'text-sky-600' : 'text-slate-400'}`} />
      <span className="leading-snug">{label}</span>
    </Link>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-68 shrink-0 transform border-r border-slate-200 bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 flex flex-col ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-4">
          <Link to="/" onClick={(e) => handleGuardedLink('/', e)} className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#123D64] text-white font-bold text-lg border border-sky-400">
              V
            </div>
            <div>
              <div className="text-sm font-bold text-[#123D64] leading-tight">VEDANTA</div>
              <div className="text-[10px] font-semibold tracking-wider text-sky-600 uppercase">Admin Panel</div>
            </div>
          </Link>
          <button onClick={() => setSidebarOpen(false)} className="rounded-lg p-1 text-slate-400 lg:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
          <div className="space-y-1">
            <NavItem to="/" icon={LayoutDashboard} label="Dashboard" />
          </div>

          <div>
            <div className="flex items-center justify-between px-3 pb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Website Pages ({navPages.length || 5})
              </span>
              <Link
                to="/pages"
                onClick={(e) => handleGuardedLink('/pages', e)}
                className="text-[11px] font-semibold text-sky-600 hover:underline"
              >
                Manage
              </Link>
            </div>
            <div className="space-y-0.5">
              {(navPages.length > 0
                ? navPages.map((p) => ({ slug: p.slug, label: p.title, icon: DEFAULT_ICON_MAP[p.slug] || FileText }))
                : [
                    { slug: 'home', label: 'Home Page', icon: Home },
                    { slug: 'about', label: 'About Us', icon: Info },
                    { slug: 'products', label: 'Products', icon: Package },
                    { slug: 'blog', label: 'Blog', icon: BookOpen },
                    { slug: 'contact', label: 'Contact Us', icon: Mail },
                  ]
              ).map((p) => (
                <NavItem key={p.slug} to={`/pages/${p.slug}`} icon={p.icon} label={p.label} />
              ))}
              <NavItem to="/pages" icon={PlusCircle} label="Add New Page / Order" />
            </div>
          </div>

          <div>
            <div className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Catalog &amp; Content
            </div>
            <div className="space-y-0.5">
              <NavItem to="/products" icon={Package} label="Products Management" />
              <NavItem to="/product-sections" icon={Layers} label="Product Page Sections" />
              <Link
                to="/inquiries"
                onClick={(e) => handleGuardedLink('/inquiries', e)}
                className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13px] font-medium transition ${
                  isActive('/inquiries')
                    ? 'bg-sky-50 text-sky-700 font-semibold shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Inbox className={`h-4 w-4 shrink-0 ${isActive('/inquiries') ? 'text-sky-600' : 'text-slate-400'}`} />
                  <span className="leading-snug">Inquiries</span>
                </span>
                {(summaryInfo?.newInquiries || 0) > 0 && (
                  <span className="rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    {summaryInfo?.newInquiries}
                  </span>
                )}
              </Link>
              <NavItem to="/contact-manager" icon={Mail} label="Contact Us Manager" />
              <NavItem to="/inquiry-settings" icon={Bell} label="Inquiry Settings" />
              <NavItem to="/blog" icon={BookOpen} label="Blog Management" />
              <NavItem to="/media" icon={ImageIcon} label="Media Library" />
            </div>
          </div>

          <div>
            <div className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Appearance, SEO &amp; System
            </div>
            <div className="space-y-0.5">
              <NavItem to="/design" icon={Palette} label="Design, Header & Footer" />
              <NavItem to="/social" icon={Share2} label="Social Media Management" />
              <NavItem to="/publishing-manager" icon={CheckSquare} label="Content Approval & Publishing Manager" />
              <NavItem to="/history" icon={History} label="Change History" />
              <NavItem to="/seo" icon={Globe} label="SEO Management" />
              <NavItem to="/admin-settings" icon={UserCog} label="Admin Settings" />
              <NavItem to="/settings" icon={Settings} label="Settings, Backups & Security" />
            </div>
          </div>
        </nav>

        {/* Bottom Guardrail Badge */}
        <div className="border-t border-slate-200 p-3">
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-800">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>Original Website ZIP Preserved</span>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 sm:px-6 backdrop-blur-sm">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Search */}
            <div className="relative flex-1">
              <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search pages, sections, products, blogs, media..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
              />

              {searchOpen && searchQuery.trim() && (
                <div className="absolute left-0 right-0 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl z-50">
                  {searchResults.length === 0 ? (
                    <div className="p-3 text-xs text-slate-500 text-center">No matching items found.</div>
                  ) : (
                    searchResults.map((r, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          requestNavigation(() => {
                            navigate(r.route);
                            setSearchOpen(false);
                            setSearchQuery('');
                          });
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-slate-50"
                      >
                        <div>
                          <div className="text-xs font-semibold text-slate-900">{r.title}</div>
                          <div className="text-[11px] text-slate-500">{r.subtitle}</div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Website Live Preview Shortcut */}
            <a
              href="/api/preview/render/home?mode=draft"
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5 text-sky-600" />
              Website Preview
            </a>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(!notifOpen);
                  setProfileOpen(false);
                }}
                className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {((summaryInfo?.newInquiries || 0) + (summaryInfo?.draftContent || 0)) > 0 && (
                  <span className={`absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ${
                    (summaryInfo?.newInquiries || 0) > 0 ? 'bg-sky-600' : 'bg-amber-500'
                  }`}>
                    {(summaryInfo?.newInquiries || 0) + (summaryInfo?.draftContent || 0)}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl z-50 text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="font-bold text-slate-900">Notifications</span>
                    {(summaryInfo?.newInquiries || 0) > 0 && (
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                        {summaryInfo?.newInquiries} New Inquiries
                      </span>
                    )}
                  </div>
                  <div className="py-2 space-y-2 max-h-80 overflow-y-auto">
                    {(summaryInfo?.recentInquiries || []).length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between px-0.5">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Recent Inquiries</span>
                          <button
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              requestNavigation(() => navigate('/inquiries'));
                            }}
                            className="text-[11px] font-semibold text-sky-600 hover:underline"
                          >
                            View All ({summaryInfo?.totalInquiries ?? 0})
                          </button>
                        </div>
                        {(summaryInfo?.recentInquiries || []).slice(0, 4).map((inq: any) => (
                          <button
                            key={inq.id}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              requestNavigation(() => navigate(`/inquiries?view=${inq.id}`));
                            }}
                            className={`w-full text-left rounded-xl p-2 transition border ${
                              inq.status === 'new'
                                ? 'bg-sky-50/70 border-sky-200 hover:bg-sky-100/70'
                                : 'bg-slate-50 border-slate-100 hover:bg-slate-100'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900 truncate">{inq.full_name}</span>
                              {inq.status === 'new' && (
                                <span className="rounded-full bg-sky-600 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">New</span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-700 truncate">{inq.product_name} · {inq.country}</div>
                            <div className="text-[10px] text-slate-400 mt-0.5">{new Date(inq.created_at).toLocaleString()}</div>
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <span className="font-semibold text-slate-800">Unpublished Drafts:</span>{' '}
                      <span className="text-sky-700 font-bold">{summaryInfo?.draftContent ?? 0}</span>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <span className="font-semibold text-slate-800">Last Backup:</span>{' '}
                      <span className="text-slate-600">
                        {summaryInfo?.lastBackup ? new Date(summaryInfo.lastBackup).toLocaleString() : 'No backup created yet'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Admin Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(!profileOpen);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 hover:bg-slate-50"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-600 text-xs font-bold text-white">
                  {(user?.name || 'A')[0].toUpperCase()}
                </div>
                <div className="hidden md:block text-left">
                  <div className="text-xs font-semibold text-slate-900 leading-none">{user?.name || 'Admin'}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">{user?.email}</div>
                </div>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl z-50 text-xs">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <div className="font-bold text-slate-900">{user?.name}</div>
                    <div className="text-slate-500 truncate">{user?.email}</div>
                  </div>
                  <Link
                    to="/admin-settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-slate-700 hover:bg-slate-50 mt-1"
                  >
                    <UserCog className="h-3.5 w-3.5" /> Admin Settings
                  </Link>
                  <Link
                    to="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-slate-700 hover:bg-slate-50"
                  >
                    <Settings className="h-3.5 w-3.5" /> Profile &amp; Security
                  </Link>
                  <button
                    type="button"
                    onClick={logout}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Safe Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
