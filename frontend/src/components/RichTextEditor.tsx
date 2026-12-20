import React, { useEffect, useRef, useState } from 'react';
import {
  Bold, Italic, Underline, List, ListOrdered, Link2, Image as ImageIcon,
  Heading2, Heading3, Quote, Table, Code, Eraser
} from 'lucide-react';
import { MediaPickerModal } from './MediaPickerModal';
import { resolveAssetUrl } from '../api/client';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
}

export function RichTextEditor({ value, onChange }: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [sourceMode, setSourceMode] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);

  useEffect(() => {
    if (!sourceMode && editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value || '';
    }
  }, [value, sourceMode]);

  const exec = (cmd: string, val?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, val);
    if (editorRef.current) onChange(editorRef.current.innerHTML);
  };

  const insertLink = () => {
    const url = window.prompt('Enter destination URL (https://... or relative path):', 'https://');
    if (url) exec('createLink', url);
  };

  const insertTable = () => {
    const html = `
      <div class="table-responsive">
        <table class="table">
          <thead><tr><th>Parameter</th><th>Specification</th></tr></thead>
          <tbody><tr><td>Purity</td><td>99.5% Sortex Clean</td></tr><tr><td>Moisture</td><td>Max 8.5%</td></tr></tbody>
        </table>
      </div><p></p>
    `;
    exec('insertHTML', html);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2.5 py-2">
        <button type="button" onClick={() => exec('formatBlock', '<h2>')} title="Heading 2" className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-200">
          <Heading2 className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => exec('formatBlock', '<h3>')} title="Heading 3" className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-200">
          <Heading3 className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => exec('formatBlock', '<p>')} title="Paragraph" className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200">
          P
        </button>
        <div className="mx-1 h-4 w-px bg-slate-300" />
        <button type="button" onClick={() => exec('bold')} title="Bold" className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-200">
          <Bold className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => exec('italic')} title="Italic" className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-200">
          <Italic className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => exec('underline')} title="Underline" className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-200">
          <Underline className="h-4 w-4" />
        </button>
        <div className="mx-1 h-4 w-px bg-slate-300" />
        <button type="button" onClick={() => exec('insertUnorderedList')} title="Bullet List" className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-200">
          <List className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => exec('insertOrderedList')} title="Numbered List" className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-200">
          <ListOrdered className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => exec('formatBlock', '<blockquote>')} title="Blockquote" className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-200">
          <Quote className="h-4 w-4" />
        </button>
        <div className="mx-1 h-4 w-px bg-slate-300" />
        <button type="button" onClick={insertLink} title="Insert Link" className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-200">
          <Link2 className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => setMediaOpen(true)} title="Insert Image" className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-200">
          <ImageIcon className="h-4 w-4" />
        </button>
        <button type="button" onClick={insertTable} title="Insert Spec Table" className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-200">
          <Table className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => exec('removeFormat')} title="Clear Formatting" className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-200">
          <Eraser className="h-4 w-4" />
        </button>
        <div className="ml-auto">
          <button
            type="button"
            onClick={() => setSourceMode(!sourceMode)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
              sourceMode ? 'bg-sky-600 text-white' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Code className="h-3.5 w-3.5" />
            {sourceMode ? 'Visual Editor' : 'HTML Source'}
          </button>
        </div>
      </div>

      {sourceMode ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={14}
          className="w-full p-4 font-mono text-xs text-slate-800 focus:outline-none"
        />
      ) : (
        <div
          ref={editorRef}
          contentEditable
          onInput={(e) => onChange((e.target as HTMLDivElement).innerHTML)}
          className="prose prose-sm max-w-none min-h-[280px] max-h-[480px] overflow-y-auto p-4 text-sm text-slate-800 focus:outline-none [&_h2]:text-lg [&_h2]:font-bold [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2.5 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-200 [&_td]:p-2 [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:p-2"
        />
      )}

      <MediaPickerModal
        open={mediaOpen}
        onClose={() => setMediaOpen(false)}
        onSelect={(file) => {
          const url = resolveAssetUrl(file.file_path);
          exec('insertHTML', `<p><img src="${url}" alt="${file.alt_text || file.original_name}" style="max-width:100%;border-radius:8px;" /></p>`);
        }}
      />
    </div>
  );
}
