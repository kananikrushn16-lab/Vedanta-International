import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText, Package, BookOpen, Image as ImageIcon, Clock, CheckCircle2,
  Search, ShieldCheck, ExternalLink, ArrowRight, Database, Activity, Sparkles
} from 'lucide-react';
import { apiRequest } from '../api/client';

export function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [creatingBackup, setCreatingBackup] = useState(false);

  const load = () => {
    setLoading(true);
    apiRequest('/api/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleQuickBackup = async () => {
    setCreatingBackup(true);
    try {
      await apiRequest('/api/backups/create', {
        method: 'POST',
        json: { label: 'Dashboard Quick Backup' },
      });
      load();
    } finally {
      setCreatingBackup(false);
    }
  };

  if (loading || !data) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading dashboard overview...</div>;
  }

  const statCards = [
    { label: 'Total Website Pages', value: data.stats.totalPages, sub: 'Strictly 5 main pages', icon: FileText, color: 'text-sky-600 bg-sky-50' },
    { label: 'Total Products', value: data.stats.totalProducts, sub: 'Spices, Rice & Pulses', icon: Package, color: 'text-indigo-600 bg-indigo-50' },
    { label: 'Total Blog Posts', value: data.stats.totalBlogPosts, sub: 'Trade Insights', icon: BookOpen, color: 'text-emerald-600 bg-emerald-50' },
    { label: 'Total Media Files', value: data.stats.totalMediaFiles, sub: 'Indexed images & docs', icon: ImageIcon, color: 'text-amber-600 bg-amber-50' },
    { label: 'Draft Content', value: data.stats.draftContent, sub: 'Pending publish', icon: Clock, color: 'text-orange-600 bg-orange-50' },
    { label: 'Published Content', value: data.stats.publishedContent, sub: 'Live in integration state', icon: CheckCircle2, color: 'text-teal-600 bg-teal-50' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Vedanta International — Admin Dashboard</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Manage all 5 website pages, 39+ products, trade blogs, media assets, design, and SEO from one place.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/api/preview/render/home?mode=draft"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink className="h-4 w-4 text-sky-600" />
            Open Website Preview
          </a>
          <button
            type="button"
            onClick={handleQuickBackup}
            disabled={creatingBackup}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
          >
            <Database className="h-4 w-4" />
            {creatingBackup ? 'Backing up...' : 'Create Backup Now'}
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {statCards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{c.label}</span>
                <div className={`rounded-xl p-2 ${c.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">{c.value}</div>
              <div className="mt-0.5 text-[11px] text-slate-400">{c.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Quick Access to Website Pages */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Quick Access — Website Page Editors ({data.pages.length} Pages)</h2>
            <p className="text-xs text-slate-500">Click any page to edit all of its sections, design, layout, images, visual editor, and SEO in one place.</p>
          </div>
          <Link
            to="/pages"
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
          >
            + Add New Page / Manage Order
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {data.pages.map((p: any) => (
            <Link
              key={p.slug}
              to={`/pages/${p.slug}`}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-sky-400 hover:bg-sky-50/40"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-slate-500">{p.fileName}</span>
                  {p.hasUnpublishedChanges ? (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">Draft</span>
                  ) : (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">Live</span>
                  )}
                </div>
                <div className="mt-2 text-sm font-bold text-slate-900 group-hover:text-sky-700">{p.title}</div>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs font-semibold text-sky-600">
                <span>Open Page Editor</span>
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Middle Row: SEO Overview, Website Preview & Backup Status */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* SEO Overview */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <Search className="h-4 w-4 text-sky-600" />
                SEO Overview
              </div>
              <Link to="/seo" className="text-xs font-semibold text-sky-600 hover:underline">Open Global SEO</Link>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
              <div className="text-xs text-slate-600">Pages with complete core SEO fields</div>
              <div className="mt-1 text-xl font-bold text-slate-900">
                {data.seoOverview.pagesConfigured} / {data.seoOverview.totalPages} Pages
              </div>
            </div>
            {data.seoOverview.missingItems.length > 0 ? (
              <div className="mt-3 space-y-1.5">
                {data.seoOverview.missingItems.map((m: any) => (
                  <Link key={m.slug} to={`/pages/${m.slug}`} className="block rounded-xl border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs text-amber-800 hover:bg-amber-50">
                    <strong>{m.page}:</strong> Missing {m.missing.join(', ')}
                  </Link>
                ))}
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                All 5 pages have SEO Title, Meta Description, Focus Keyword, and OG Image configured.
              </div>
            )}
          </div>
          <p className="mt-3 text-[11px] text-slate-400">Note: Technical SEO checks do not guarantee search engine rankings.</p>
        </div>

        {/* Website Preview Card */}
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <Sparkles className="h-4 w-4 text-sky-600" />
                Live Website Preview
              </div>
              <Link to="/pages/home" className="text-xs font-semibold text-sky-600 hover:underline">Visual Editor</Link>
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 h-44 relative">
              <iframe
                src="/api/preview/render/home?mode=draft"
                title="Home Mini Preview"
                sandbox="allow-same-origin"
                scrolling="no"
                tabIndex={-1}
                className="w-[200%] h-[200%] origin-top-left scale-50 pointer-events-none border-0"
              />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-xs text-slate-500">Draft preview of index.html</span>
            <a href="/api/preview/render/home?mode=draft" target="_blank" rel="noreferrer" className="text-xs font-semibold text-sky-600 hover:underline">
              Full Screen &rarr;
            </a>
          </div>
        </div>

        {/* Backup Status */}
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Backup &amp; Recovery Status
              </div>
              <Link to="/settings" className="text-xs font-semibold text-sky-600 hover:underline">Manage Backups</Link>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                <div className="text-slate-500">Total Saved Backups</div>
                <div className="text-lg font-bold text-slate-900 mt-0.5">{data.backupStatus.totalBackups}</div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                <div className="text-slate-500">Latest Backup</div>
                {data.backupStatus.lastBackup ? (
                  <>
                    <div className="font-semibold text-slate-800 mt-0.5 break-words">{data.backupStatus.lastBackup.label}</div>
                    <div className="text-slate-500 mt-0.5">{new Date(data.backupStatus.lastBackup.created_at).toLocaleString()}</div>
                  </>
                ) : (
                  <div className="text-slate-600 mt-0.5">No backups created yet. Click "Create Backup Now".</div>
                )}
              </div>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-slate-500">Automatic safety backups are created before every page publish or backup restore.</p>
        </div>
      </div>

      {/* Bottom Row: Recent Changes & Recent Admin Activities */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Recent Content &amp; Version Changes</h3>
          <div className="divide-y divide-slate-100">
            {data.recentChanges.map((v: any) => (
              <div key={v.id} className="py-2.5 flex items-center justify-between gap-2 text-xs min-w-0">
                <div className="min-w-0 flex-1 break-words">
                  <span className="font-semibold text-slate-800">{v.entity_label}</span>
                  <span className="text-slate-500"> — {v.changed_summary}</span>
                </div>
                <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  {new Date(v.created_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 mb-3">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-sm font-bold text-slate-900">Recent Admin Activities</h3>
          </div>
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {data.recentActivities.map((a: any) => (
              <div key={a.id} className="py-2.5 flex items-start justify-between gap-2 text-xs min-w-0">
                <div className="min-w-0 flex-1 break-words">
                  <span className="font-semibold text-slate-800">{a.action}</span>
                  <div className="text-slate-500 mt-0.5 break-all">{a.details}</div>
                </div>
                <div className="text-right shrink-0 text-[11px] text-slate-400">
                  <div className="truncate max-w-[130px]">{a.user_email}</div>
                  <div>{new Date(a.created_at).toLocaleTimeString()}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
