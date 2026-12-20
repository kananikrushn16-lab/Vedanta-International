import React, { useEffect, useRef, useState } from 'react';
import {
  Monitor, Tablet, Smartphone, Save, Send, Undo2, Redo2, Eye, ZoomIn, ZoomOut,
  LogOut, Plus, Copy, Trash2, EyeOff, Lock, Unlock, GripVertical, ArrowUp, ArrowDown,
  PanelLeft, PanelRight, ChevronRight, Layers, Type, Image as ImageIcon, MousePointer2,
  Palette, AlertCircle, CheckCircle2, X, Maximize2, Minimize2
} from 'lucide-react';
import { PageSection, PageSummary } from '../types';
import { VisualInspectorPanel, VisualTargetType } from './VisualInspectorPanel';
import { ConfirmModal } from './ConfirmModal';
import { clearVisualSessionStorage } from '../utils/visualSessionStorage';

interface DomTreeNode {
  nodeId: string;
  groupId: string;
  label: string;
  tag: string;
  children: DomTreeNode[];
}

interface DomTreeSection {
  sectionId: string;
  label: string;
  children: DomTreeNode[];
}

interface VisualEditorProps {
  pageSlug: string;
  pageTitle: string;
  allPages: PageSummary[];
  sections: PageSection[];
  footerConfig?: any;
  refreshKey: number;
  hasUnsavedLocal: boolean;
  saving?: boolean;
  submitting?: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSelectPage: (slug: string) => void;
  onUpdateSection: (updated: PageSection) => void;
  onUpdateFooterConfig?: (nextFooter: any) => void;
  onReorderSections: (reordered: PageSection[]) => void;
  onAddSection: (preset?: 'standard' | 'cards' | 'cta') => void;
  onDuplicateSection: (sec: PageSection) => void;
  onDeleteSection: (sec: PageSection) => void;
  onSaveDraft: () => Promise<void>;
  onSubmitForApproval: () => Promise<void>;
  onDiscardChanges: () => Promise<void>;
  onExit: () => void;
}

export function VisualEditor({
  pageSlug,
  pageTitle,
  allPages,
  sections,
  footerConfig,
  refreshKey,
  hasUnsavedLocal,
  saving = false,
  submitting = false,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSelectPage,
  onUpdateSection,
  onUpdateFooterConfig,
  onReorderSections,
  onAddSection,
  onDuplicateSection,
  onDeleteSection,
  onSaveDraft,
  onSubmitForApproval,
  onDiscardChanges,
  onExit,
}: VisualEditorProps) {
  const editorRootRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const afterIframeRef = useRef<HTMLIFrameElement | null>(null);
  const compareOpenRef = useRef(false);

  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [zoom, setZoom] = useState<number>(100);
  // Collapsible overlay drawers start closed so live preview opens 100vw x 100vh edge-to-edge
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [leftTab, setLeftTab] = useState<'sections' | 'layers'>('sections');

  const [selectedSectionId, setSelectedSectionId] = useState<string>(sections[0]?.id || '');
  const [selectedTarget, setSelectedTarget] = useState<VisualTargetType>('section');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('root');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [selectedNodeLabel, setSelectedNodeLabel] = useState<string>('Main Section Background');
  const [elementIndex, setElementIndex] = useState<number>(0);
  const [imageSlot, setImageSlot] = useState<string>('');
  const [domTree, setDomTree] = useState<DomTreeSection[]>([]);
  const [collapsedNodes, setCollapsedNodes] = useState<Record<string, boolean>>({});
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  // Modals
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareMode, setCompareMode] = useState<'side-by-side' | 'after' | 'before'>('side-by-side');
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [pendingPageSwitch, setPendingPageSwitch] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [discardError, setDiscardError] = useState('');
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PageSection | null>(null);

  useEffect(() => {
    compareOpenRef.current = compareOpen;
  }, [compareOpen]);

  // Keep selectedSectionId valid when page changes (allow 'cms-global-footer')
  useEffect(() => {
    if (selectedSectionId !== 'cms-global-footer' && !sections.some((s) => s.id === selectedSectionId)) {
      setSelectedSectionId(sections[0]?.id || '');
      setSelectedTarget('section');
      setSelectedNodeId('root');
      setSelectedGroupId('');
      setSelectedNodeLabel('Main Section Background');
      setElementIndex(0);
    }
  }, [pageSlug, sections]);

  // Sync browser Fullscreen API state when user presses Esc
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullScreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullScreen = async () => {
    if (!isFullScreen) {
      setLeftOpen(false);
      setRightOpen(false);
      setZoom(100);
      setIsFullScreen(true);
      try {
        if (editorRootRef.current?.requestFullscreen && !document.fullscreenElement) {
          await editorRootRef.current.requestFullscreen();
        }
      } catch {
        // Fallback still maximizes 100vw x 100vh cleanly inside viewport
      }
    } else {
      setIsFullScreen(false);
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // ignore
      }
    }
  };

  // Keyboard shortcuts (Ctrl+Z Undo, Ctrl+Y / Ctrl+Shift+Z Redo)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (canUndo) {
          e.preventDefault();
          onUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        if (canRedo) {
          e.preventDefault();
          onRedo();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canUndo, canRedo, onUndo, onRedo]);

  // Receive clicks, DOM hierarchy tree, & inline double-click text edits from the iframe
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (compareOpenRef.current) return;
      if (iframeRef.current?.contentWindow && event.source && event.source !== iframeRef.current.contentWindow) {
        return;
      }
      if (event.data?.type === 'CMS_DOM_TREE' && Array.isArray(event.data.sections)) {
        setDomTree(event.data.sections);
      } else if (event.data?.type === 'CMS_SELECT_ELEMENT' && event.data.sectionId) {
        setSelectedSectionId(event.data.sectionId);
        setSelectedNodeId(event.data.nodeId || 'root');
        setSelectedGroupId(event.data.groupId || '');
        setSelectedNodeLabel(event.data.nodeLabel || event.data.nodeId || 'Element');
        setSelectedTarget((event.data.targetType as VisualTargetType) || 'element');
        setElementIndex(Number(event.data.index || 0));
        setImageSlot(String(event.data.slot || ''));
        setRightOpen(true);
      } else if (event.data?.type === 'CMS_INLINE_TEXT' && event.data.sectionId) {
        const sec = sections.find((s) => s.id === event.data.sectionId);
        if (!sec || sec.locked) return;
        const val = String(event.data.value ?? '');
        const t = event.data.targetType as string;
        const idx = Number(event.data.index || 0);
        if (t === 'heading') {
          onUpdateSection({ ...sec, content: { ...sec.content, heading: val, headingHtml: '' } });
        } else if (t === 'badge') {
          onUpdateSection({ ...sec, content: { ...sec.content, badge: val } });
        } else if (t === 'paragraph') {
          const paras = [...(sec.content.paragraphs || [])];
          paras[idx] = val;
          onUpdateSection({ ...sec, content: { ...sec.content, paragraphs: paras } });
        } else if (t === 'button') {
          const btns = [...(sec.content.buttons || [])];
          if (btns[idx]) {
            btns[idx] = { ...btns[idx], text: val };
            onUpdateSection({ ...sec, content: { ...sec.content, buttons: btns } });
          }
        }
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [sections, onUpdateSection]);

  // Sync live React edits immediately into the preview iframe via postMessage
  const syncLiveToIframe = () => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        {
          type: 'CMS_LIVE_APPLY',
          sections,
          footerElementStyles: footerConfig?.elementStyles || {},
          selectedSectionId,
          selectedNodeId,
          selectedTarget,
          selectedIndex: elementIndex,
        },
        '*'
      );
    } catch {
      // ignore cross-timing before iframe mount
    }
  };

  const syncCompareAfterIframe = () => {
    try {
      afterIframeRef.current?.contentWindow?.postMessage(
        {
          type: 'CMS_LIVE_APPLY',
          sections,
          footerElementStyles: footerConfig?.elementStyles || {},
          selectedSectionId: '',
          selectedNodeId: '',
          selectedTarget: '',
          selectedIndex: 0,
        },
        '*'
      );
    } catch {
      // ignore cross-timing before iframe mount
    }
  };

  useEffect(() => {
    syncLiveToIframe();
    if (compareOpen) {
      syncCompareAfterIframe();
    }
  }, [sections, footerConfig, selectedSectionId, selectedNodeId, selectedTarget, elementIndex, compareOpen, compareMode]);

  const selectedSection = sections.find((s) => s.id === selectedSectionId) || sections[0];
  const frameWidth = viewport === 'desktop' ? '100%' : viewport === 'tablet' ? '768px' : '390px';

  const handleDropSection = (dropIdx: number) => {
    if (dragIdx === null || dragIdx === dropIdx) {
      setDragIdx(null);
      return;
    }
    const copy = [...sections];
    const [moved] = copy.splice(dragIdx, 1);
    copy.splice(dropIdx, 0, moved);
    const reordered = copy.map((s, i) => ({ ...s, order: i + 1 }));
    onReorderSections(reordered);
    setDragIdx(null);
  };

  const moveSectionBy = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    onReorderSections(copy.map((s, i) => ({ ...s, order: i + 1 })));
  };

  const handleOpenComparePreview = () => {
    setCompareOpen(true);
  };

  const attemptExit = () => {
    setDiscardError('');
    if (hasUnsavedLocal) {
      setConfirmExitOpen(true);
    } else {
      void clearVisualSessionStorage(pageSlug);
      onExit();
    }
  };

  const attemptPageChange = (nextSlug: string) => {
    if (nextSlug === pageSlug) return;
    setDiscardError('');
    if (hasUnsavedLocal) {
      setPendingPageSwitch(nextSlug);
    } else {
      void clearVisualSessionStorage(pageSlug);
      onSelectPage(nextSlug);
    }
  };

  const pagesList = allPages.length > 0
    ? allPages
    : [
        { slug: 'home', title: 'Home Page' },
        { slug: 'about', title: 'About Us' },
        { slug: 'products', title: 'Product Page' },
        { slug: 'blog', title: 'Blog Page' },
        { slug: 'contact', title: 'Contact Us' },
      ];

  return (
    <div ref={editorRootRef} className="fixed inset-0 z-50 w-screen h-screen overflow-hidden bg-white select-none">
      {/* FULL-SCREEN WEBSITE PREVIEW CANVAS (True 100vw x 100vh Edge-to-Edge) */}
      <main
        className={`w-screen h-screen overflow-auto p-0 m-0 flex justify-center items-start ${
          viewport === 'desktop' ? 'bg-white' : 'bg-slate-900'
        }`}
      >
        <div
          style={{
            width: viewport === 'desktop' ? '100vw' : frameWidth,
            maxWidth: '100vw',
            height: zoom === 100 ? '100vh' : `${Math.round(10000 / zoom)}vh`,
            transform: zoom === 100 ? undefined : `scale(${zoom / 100})`,
            transformOrigin: 'top center',
          }}
          className={`transition-all duration-200 ${
            viewport === 'desktop' ? '' : 'shadow-2xl border-x border-slate-700/40 bg-white'
          }`}
        >
          <iframe
            ref={iframeRef}
            key={`${pageSlug}-${refreshKey}`}
            src={`/api/preview/render/${pageSlug}?mode=draft&visual=1`}
            onLoad={syncLiveToIframe}
            title={`Visual Editor - ${pageSlug}`}
            style={{ width: '100%', height: '100%' }}
            className="block w-full h-full border-0 m-0 p-0 bg-white"
          />
        </div>
      </main>

      {/* FLOATING TOP TOOLBAR (Hidden in Pure Full Screen to show 100% unobstructed website) */}
      {!isFullScreen && (
        <header className="fixed top-0 left-0 right-0 z-40 flex h-11 items-center justify-between gap-2 border-b border-slate-200/90 bg-white/95 backdrop-blur-md px-3 shadow-sm overflow-x-auto">
          {/* Left: Brand, Panel Toggles, Status */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setLeftOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                leftOpen ? 'border-[#0088C8] bg-[#DDF3FF] text-[#123D64]' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title="Toggle Pages, Sections & Layers"
            >
              <PanelLeft className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Sections</span>
            </button>

            <div className="flex items-center gap-1.5 px-2 border-r border-slate-200">
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#123D64] text-[10px] font-extrabold text-white">
                VI
              </div>
              <span className="hidden sm:inline text-xs font-bold text-[#123D64]">{pageTitle}</span>
            </div>

            {hasUnsavedLocal ? (
              <span className="hidden md:inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                <AlertCircle className="h-3 w-3" /> Unsaved
              </span>
            ) : (
              <span className="hidden md:inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" /> Synced
              </span>
            )}
          </div>

          {/* Center: Undo/Redo, Responsive Viewports, Zoom, Preview */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                disabled={!canUndo}
                onClick={onUndo}
                className="rounded-md p-1 text-slate-700 hover:bg-white disabled:opacity-35"
                title="Undo (Ctrl+Z)"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={onRedo}
                className="rounded-md p-1 text-slate-700 hover:bg-white disabled:opacity-35"
                title="Redo (Ctrl+Y)"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Device Viewports */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              {[
                { id: 'desktop', icon: Monitor, label: 'Desktop' },
                { id: 'tablet', icon: Tablet, label: 'Tablet' },
                { id: 'mobile', icon: Smartphone, label: 'Mobile' },
              ].map((v) => {
                const Icon = v.icon;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setViewport(v.id as any)}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                      viewport === v.id ? 'bg-white text-[#123D64] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title={`${v.label} Preview`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden lg:inline">{v.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Zoom Controls */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-1 py-0.5 text-[11px] font-semibold text-slate-700">
              <button
                type="button"
                disabled={zoom <= 60}
                onClick={() => setZoom((z) => Math.max(60, z - 10))}
                className="p-0.5 hover:text-[#0088C8] disabled:opacity-35"
                title="Zoom Out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(100)}
                className="px-1 font-mono text-[11px] text-[#123D64]"
                title="Reset Zoom to 100%"
              >
                {zoom}%
              </button>
              <button
                type="button"
                disabled={zoom >= 140}
                onClick={() => setZoom((z) => Math.min(140, z + 10))}
                className="p-0.5 hover:text-[#0088C8] disabled:opacity-35"
                title="Zoom In"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleOpenComparePreview}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              title="Preview Before vs After"
            >
              <Eye className="h-3.5 w-3.5 text-[#0088C8]" />
              <span className="hidden md:inline">Preview</span>
            </button>

            <button
              type="button"
              onClick={toggleFullScreen}
              className="inline-flex items-center gap-1 rounded-lg border border-[#0088C8]/40 bg-[#DDF3FF]/70 px-2.5 py-1 text-[11px] font-bold text-[#123D64] hover:bg-[#C8E0F0]"
              title="Full Screen Preview (100vw x 100vh)"
            >
              <Maximize2 className="h-3.5 w-3.5 text-[#0088C8]" />
              <span className="hidden md:inline">Full Screen</span>
            </button>
          </div>

          {/* Right: Save Draft, Submit for Approval, Inspector Toggle, Exit */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={saving}
              onClick={onSaveDraft}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-[#DDF3FF] px-2.5 py-1 text-[11px] font-bold text-[#123D64] hover:bg-[#C8E0F0] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save as Draft'}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmSubmitOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0088C8] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#0073a9] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Submitting...' : 'Submit for Approval'}
            </button>

            <button
              type="button"
              onClick={() => setRightOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                rightOpen ? 'border-[#0088C8] bg-[#DDF3FF] text-[#123D64]' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title="Toggle Editing Controls Panel"
            >
              <PanelRight className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Edit Controls</span>
            </button>

            <button
              type="button"
              onClick={attemptExit}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Exit Editor</span>
            </button>
          </div>
        </header>
      )}

      {/* MINIMAL FLOATING EXIT FULL SCREEN BAR (Shown ONLY in Pure Full Screen Mode) */}
      {isFullScreen && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-md">
          {[
            { id: 'desktop', icon: Monitor, label: 'Desktop' },
            { id: 'tablet', icon: Tablet, label: 'Tablet' },
            { id: 'mobile', icon: Smartphone, label: 'Mobile' },
          ].map((v) => {
            const Icon = v.icon;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setViewport(v.id as any)}
                className={`rounded-lg p-1.5 transition ${
                  viewport === v.id ? 'bg-[#123D64] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
                title={`${v.label} Preview`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            );
          })}
          <div className="h-4 w-px bg-slate-200 mx-0.5" />
          <button
            type="button"
            onClick={toggleFullScreen}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#123D64] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0B2540]"
          >
            <Minimize2 className="h-3.5 w-3.5" /> Exit Full Screen
          </button>
        </div>
      )}

      {/* COLLAPSIBLE LEFT OVERLAY PANEL: PAGES, SECTIONS & LAYERS */}
      {!isFullScreen && leftOpen && (
        <aside className="fixed top-12 left-2.5 bottom-2.5 z-40 w-[275px] max-w-[85vw] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-[#123D64] px-3 py-2 text-white">
            <span className="text-xs font-bold">Pages, Sections &amp; Layers</span>
            <button
              type="button"
              onClick={() => setLeftOpen(false)}
              className="rounded-md p-0.5 hover:bg-white/15"
              title="Collapse Panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {/* Page Selector */}
          <div className="border-b border-slate-200 p-3 space-y-2 bg-slate-50">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Website Page
            </label>
            <select
              value={pageSlug}
              onChange={(e) => attemptPageChange(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#123D64]"
            >
              {pagesList.map((p: any) => (
                <option key={p.slug} value={p.slug}>
                  {p.title}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setLeftTab('sections')}
                className={`rounded-lg py-1 transition ${
                  leftTab === 'sections' ? 'bg-white text-[#123D64] shadow-xs' : 'text-slate-600'
                }`}
              >
                Sections ({sections.length})
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('layers')}
                className={`rounded-lg py-1 transition ${
                  leftTab === 'layers' ? 'bg-white text-[#123D64] shadow-xs' : 'text-slate-600'
                }`}
              >
                Layers
              </button>
            </div>
          </div>

          {leftTab === 'sections' ? (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100">
                <span className="text-[11px] font-bold text-slate-700">Drag to Reorder</span>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAddMenuOpen((o) => !o)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0088C8] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0073a9]"
                  >
                    <Plus className="h-3 w-3" /> Add Section
                  </button>
                  {addMenuOpen && (
                    <div className="absolute right-0 mt-1 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl z-20 text-xs">
                      {[
                        { id: 'standard', label: 'Content Section' },
                        { id: 'cards', label: 'Feature Grid Cards' },
                        { id: 'cta', label: 'Call To Action Banner' },
                      ].map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setAddMenuOpen(false);
                            onAddSection(preset.id as any);
                          }}
                          className="w-full rounded-lg px-2.5 py-1.5 text-left font-medium text-slate-700 hover:bg-[#DDF3FF] hover:text-[#123D64]"
                        >
                          + {preset.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                {sections.map((sec, idx) => {
                  const isActive = sec.id === selectedSection?.id;
                  return (
                    <div
                      key={sec.id}
                      draggable={!sec.locked}
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropSection(idx)}
                      className={`rounded-xl border p-2 transition ${
                        isActive
                          ? 'border-[#0088C8] bg-[#DDF3FF]/50'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      } ${!sec.visible ? 'opacity-60' : ''}`}
                    >
                      <div className="flex items-center gap-1.5">
                        <GripVertical className={`h-3.5 w-3.5 shrink-0 ${sec.locked ? 'text-slate-200' : 'text-slate-400 cursor-grab'}`} />
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSectionId(sec.id);
                            setSelectedTarget('section');
                            setRightOpen(true);
                          }}
                          className="flex-1 text-left min-w-0"
                        >
                          <div className="text-[11px] font-bold text-[#123D64] truncate">
                            {idx + 1}. {sec.name}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {sec.content?.heading || sec.type}
                          </div>
                        </button>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-1 border-t border-slate-100 pt-1.5">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => onUpdateSection({ ...sec, visible: !sec.visible })}
                            className="rounded p-1 hover:bg-slate-100"
                            title={sec.visible ? 'Hide section' : 'Show section'}
                          >
                            {sec.visible ? <Eye className="h-3 w-3 text-emerald-600" /> : <EyeOff className="h-3 w-3 text-slate-400" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateSection({ ...sec, locked: !sec.locked })}
                            className="rounded p-1 hover:bg-slate-100"
                            title={sec.locked ? 'Unlock section' : 'Lock section'}
                          >
                            {sec.locked ? <Lock className="h-3 w-3 text-amber-600" /> : <Unlock className="h-3 w-3 text-slate-400" />}
                          </button>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveSectionBy(idx, -1)}
                            className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                            title="Move Up"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === sections.length - 1}
                            onClick={() => moveSectionBy(idx, 1)}
                            className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                            title="Move Down"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => onDuplicateSection(sec)}
                            className="rounded p-1 text-slate-500 hover:bg-slate-100"
                            title="Duplicate Section"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(sec.locked)}
                            onClick={() => setDeleteTarget(sec)}
                            className="rounded p-1 text-rose-500 hover:bg-rose-50 disabled:opacity-30"
                            title="Delete Section"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Global Footer entry */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSectionId('cms-global-footer');
                    setSelectedNodeId('root');
                    setSelectedGroupId('');
                    setSelectedNodeLabel('Footer Background');
                    setSelectedTarget('background');
                    setRightOpen(true);
                    iframeRef.current?.contentWindow?.postMessage({ type: 'CMS_FOCUS_NODE', sectionId: 'cms-global-footer', nodeId: 'root' }, '*');
                  }}
                  className={`w-full rounded-xl border p-2.5 text-left transition ${
                    selectedSectionId === 'cms-global-footer'
                      ? 'border-[#0088C8] bg-[#DDF3FF]/60'
                      : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  <div className="text-[11px] font-bold text-[#123D64]">Footer (Global Across Pages)</div>
                  <div className="text-[10px] text-slate-500">Edit footer columns, brand box, divider &amp; bottom bar</div>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-2.5 space-y-2 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[10px] text-slate-600">
                Full DOM Hierarchy for <strong>{pageTitle}</strong>. Expand any section or card to select individual backgrounds, icons, points, or text boxes.
              </div>

              {domTree.length === 0 ? (
                <div className="p-4 text-center text-slate-400">Loading page element hierarchy...</div>
              ) : (
                <div className="space-y-1.5">
                  {domTree.map((secTree) => {
                    const secObj = sections.find((s) => s.id === secTree.sectionId);
                    const secTitle = secTree.sectionId === 'cms-global-footer'
                      ? 'Footer (Global)'
                      : secObj?.name || secTree.label;
                    const secExpKey = `sec:${secTree.sectionId}`;
                    const secExpanded = collapsedNodes[secExpKey] === undefined
                      ? secTree.sectionId === selectedSectionId
                      : !collapsedNodes[secExpKey];

                    const selectLayerNode = (nodeId: string, groupId: string, label: string, tag = 'div') => {
                      setSelectedSectionId(secTree.sectionId);
                      setSelectedNodeId(nodeId);
                      setSelectedGroupId(groupId);
                      setSelectedNodeLabel(label);
                      setSelectedTarget(
                        tag === 'img'
                          ? 'image'
                          : nodeId.startsWith('btn-')
                          ? 'button'
                          : nodeId.startsWith('heading-')
                          ? 'heading'
                          : nodeId.startsWith('badge-')
                          ? 'badge'
                          : nodeId.startsWith('p-')
                          ? 'paragraph'
                          : nodeId === 'root' || nodeId === 'overlay'
                          ? 'background'
                          : 'element'
                      );
                      setRightOpen(true);
                      iframeRef.current?.contentWindow?.postMessage(
                        { type: 'CMS_FOCUS_NODE', sectionId: secTree.sectionId, nodeId },
                        '*'
                      );
                    };

                    const renderNodes = (nodes: DomTreeNode[], depth = 0): React.ReactNode =>
                      nodes.map((node) => {
                        const nExpKey = `node:${secTree.sectionId}:${node.nodeId}`;
                        const hasKids = Array.isArray(node.children) && node.children.length > 0;
                        const isExpanded = !collapsedNodes[nExpKey] && depth < 2 ? true : Boolean(collapsedNodes[nExpKey] === false);
                        const isNodeActive =
                          selectedSectionId === secTree.sectionId && selectedNodeId === node.nodeId;
                        const hasOverrides = Boolean(
                          (secTree.sectionId === 'cms-global-footer'
                            ? footerConfig?.elementStyles?.[node.nodeId]
                            : secObj?.elementStyles?.[node.nodeId])
                        );

                        return (
                          <div key={`${secTree.sectionId}-${node.nodeId}`} className="select-none">
                            <div
                              className={`flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] transition ${
                                isNodeActive
                                  ? 'bg-[#123D64] text-white font-semibold'
                                  : 'hover:bg-slate-100 text-slate-700'
                              }`}
                              style={{ paddingLeft: `${depth * 10 + 6}px` }}
                            >
                              {hasKids ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCollapsedNodes((prev) => ({
                                      ...prev,
                                      [nExpKey]: isExpanded ? true : false,
                                    }));
                                  }}
                                  className="p-0.5 text-[10px] opacity-70 hover:opacity-100"
                                >
                                  {isExpanded ? '▾' : '▸'}
                                </button>
                              ) : (
                                <span className="w-3 inline-block text-center opacity-30">•</span>
                              )}
                              <button
                                type="button"
                                onClick={() => selectLayerNode(node.nodeId, node.groupId, node.label, node.tag)}
                                className="flex-1 text-left truncate"
                                title={node.label}
                              >
                                {node.label}
                              </button>
                              {hasOverrides && (
                                <span className="h-1.5 w-1.5 rounded-full bg-[#0088C8] shrink-0" title="Custom style applied" />
                              )}
                            </div>
                            {hasKids && isExpanded && renderNodes(node.children, depth + 1)}
                          </div>
                        );
                      });

                    return (
                      <div key={secTree.sectionId} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                        <div
                          className={`flex items-center justify-between px-2 py-1.5 text-[11px] font-bold ${
                            selectedSectionId === secTree.sectionId ? 'bg-[#DDF3FF] text-[#123D64]' : 'bg-slate-50 text-slate-800'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedNodes((prev) => ({
                                ...prev,
                                [secExpKey]: secExpanded ? true : false,
                              }))
                            }
                            className="flex items-center gap-1.5 flex-1 text-left min-w-0"
                          >
                            <span className="text-[10px]">{secExpanded ? '▾' : '▸'}</span>
                            <Layers className="h-3 w-3 text-[#0088C8] shrink-0" />
                            <span className="truncate">{secTitle}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => selectLayerNode('root', '', 'Main Section Background', 'section')}
                            className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-white border border-slate-200 text-[#123D64] hover:border-[#0088C8]"
                          >
                            BG
                          </button>
                        </div>
                        {secExpanded && (
                          <div className="p-1.5 border-t border-slate-100 space-y-0.5">
                            <button
                              type="button"
                              onClick={() => selectLayerNode('root', '', 'Main Background')}
                              className={`w-full flex items-center gap-1.5 rounded-lg px-2 py-1 text-left text-[11px] font-semibold ${
                                selectedSectionId === secTree.sectionId && selectedNodeId === 'root'
                                  ? 'bg-[#123D64] text-white'
                                  : 'hover:bg-slate-100 text-slate-700'
                              }`}
                            >
                              <Palette className="h-3 w-3 text-[#0088C8]" /> Main Background
                            </button>
                            {renderNodes(secTree.children, 0)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </aside>
      )}

      {/* COLLAPSIBLE RIGHT OVERLAY PANEL: CONTEXTUAL EDITING CONTROLS */}
      {!isFullScreen && rightOpen && (
        <aside className="fixed top-12 right-2.5 bottom-2.5 z-40 w-[335px] max-w-[92vw] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-[#123D64] px-3 py-2 text-white shrink-0">
            <span className="text-xs font-bold">Editing Controls</span>
            <button
              type="button"
              onClick={() => setRightOpen(false)}
              className="rounded-md p-0.5 hover:bg-white/15"
              title="Collapse Inspector"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 min-h-0 flex flex-col">
            <VisualInspectorPanel
              section={selectedSection}
              targetType={selectedTarget}
              elementIndex={elementIndex}
              imageSlot={imageSlot}
              selectedNodeId={selectedNodeId}
              selectedGroupId={selectedGroupId}
              selectedNodeLabel={selectedNodeLabel}
              isFooter={selectedSectionId === 'cms-global-footer'}
              footerConfig={footerConfig}
              onUpdateFooterConfig={onUpdateFooterConfig}
              onSelectNodeKey={(key) => {
                setSelectedNodeId(key);
                if (key.startsWith('group:')) {
                  setSelectedNodeLabel(`All ${key.slice(6)} (Group)`);
                }
              }}
              viewport={viewport}
              onViewportChange={setViewport}
              onUpdateSection={onUpdateSection}
            />
          </div>
        </aside>
      )}

      {/* BEFORE VS AFTER PREVIEW MODAL */}
      {compareOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-xs">
          <div className="flex h-[92vh] w-full max-w-7xl flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3">
              <div>
                <h3 className="text-sm font-bold text-[#123D64]">
                  Preview Before vs After — {pageTitle}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Inspect your current live website alongside your updated Visual Editor draft before submitting for approval.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
                  {[
                    ['side-by-side', 'Side by Side'],
                    ['after', 'After (Draft)'],
                    ['before', 'Before (Live)'],
                  ].map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCompareMode(id as any)}
                      className={`rounded-lg px-2.5 py-1 ${
                        compareMode === id ? 'bg-[#123D64] text-white' : 'text-slate-600'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setCompareOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className={`flex-1 grid min-h-0 bg-slate-100 p-3 gap-3 ${compareMode === 'side-by-side' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
              {(compareMode === 'side-by-side' || compareMode === 'before') && (
                <div className="flex flex-col min-h-0 rounded-xl border border-slate-300 bg-white overflow-hidden">
                  <div className="border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700">
                    BEFORE (Current Live Website)
                  </div>
                  <iframe
                    src={`/api/preview/render/${pageSlug}?mode=published`}
                    title="Before Live Website"
                    className="flex-1 w-full"
                  />
                </div>
              )}
              {(compareMode === 'side-by-side' || compareMode === 'after') && (
                <div className="flex flex-col min-h-0 rounded-xl border border-[#0088C8] bg-white overflow-hidden">
                  <div className="border-b border-sky-200 bg-[#DDF3FF] px-3 py-1.5 text-[11px] font-bold text-[#123D64]">
                    AFTER (Your Updated Preview)
                  </div>
                  <iframe
                    ref={afterIframeRef}
                    src={`/api/preview/render/${pageSlug}?mode=draft&visual=1`}
                    onLoad={syncCompareAfterIframe}
                    title="After Updated Preview"
                    className="flex-1 w-full"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBMIT FOR APPROVAL CONFIRM */}
      <ConfirmModal
        open={confirmSubmitOpen}
        title="Submit Visual Changes for Approval?"
        message={`Submit all text, image, color, layout, and responsive changes for "${pageTitle}" to Content Approval & Publishing Manager? Nothing goes live until approved.`}
        confirmLabel="Submit for Approval"
        loading={submitting}
        onCancel={() => setConfirmSubmitOpen(false)}
        onConfirm={async () => {
          await onSubmitForApproval();
          setConfirmSubmitOpen(false);
        }}
      />

      {/* EXIT WITH UNSAVED CHANGES WARNING */}
      <ConfirmModal
        open={confirmExitOpen}
        title="Discard Unsaved Changes & Exit?"
        message="You have unsaved edits in the Live Visual Editor. Save as Draft to keep them, or permanently discard all unsaved changes and restore the last saved version."
        confirmLabel="Discard Changes & Exit"
        danger
        loading={discarding}
        error={discardError}
        onCancel={() => {
          if (discarding) return;
          setDiscardError('');
          setConfirmExitOpen(false);
        }}
        onConfirm={async () => {
          setDiscarding(true);
          setDiscardError('');
          try {
            await onDiscardChanges();
            setConfirmExitOpen(false);
            onExit();
          } catch (err: any) {
            setDiscardError(err?.message || 'Failed to discard unsaved changes and reload the last saved version.');
          } finally {
            setDiscarding(false);
          }
        }}
      />

      {/* PAGE SWITCH WITH UNSAVED CHANGES WARNING */}
      <ConfirmModal
        open={Boolean(pendingPageSwitch)}
        title="Switch Page With Unsaved Changes?"
        message="Switching to another website page will permanently discard your current unsaved visual edits and restore the last saved version unless you Save as Draft first."
        confirmLabel="Discard Changes & Switch Page"
        danger
        loading={discarding}
        error={discardError}
        onCancel={() => {
          if (discarding) return;
          setDiscardError('');
          setPendingPageSwitch(null);
        }}
        onConfirm={async () => {
          const nxt = pendingPageSwitch;
          if (!nxt) return;
          setDiscarding(true);
          setDiscardError('');
          try {
            await onDiscardChanges();
            setPendingPageSwitch(null);
            onSelectPage(nxt);
          } catch (err: any) {
            setDiscardError(err?.message || 'Failed to discard unsaved changes and reload the last saved version.');
          } finally {
            setDiscarding(false);
          }
        }}
      />

      {/* DELETE SECTION CONFIRM */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Section?"
        message={deleteTarget ? `Remove "${deleteTarget.name}" from this page? You can restore anytime using Undo.` : ''}
        confirmLabel="Delete Section"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteSection(deleteTarget);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
