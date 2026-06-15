/**
 * VendorNewPurchaseOrder.tsx
 *
 * ROUTE: /vendor/purchase-order/new
 *
 * IMPORTANT — Router ordering:
 *   The route for this component MUST be declared BEFORE the /:id wildcard route,
 *   otherwise React Router will treat "new" as a purchase-order ID.
 *
 *   Example (App.tsx / router file):
 *     <Route path="/vendor/purchase-order/new" element={<VendorNewPurchaseOrder />} />
 *     <Route path="/vendor/purchase-order/:id"  element={<VendorPurchaseOrderDetails />} />
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import {
  ArrowLeft,
  Upload,
  X,
  CheckCircle,
  ChevronDown,
  FileText,
  File,
  FileSpreadsheet,
  Image as ImageIcon,
  Send,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

type DocMode = 'BOM' | 'Drawing' | 'Both';

interface DroppedFile {
  file: File;
  previewUrl?: string; // object URL for images
}

// ─── File icon helper ─────────────────────────────────────────────────────────

function getFileTypeInfo(file: File): {
  icon: React.ReactNode;
  color: string;
  bg: string;
  label: string;
  isImage: boolean;
} {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'tif', 'webp', 'gif'].includes(ext)) {
    return { icon: <ImageIcon className="w-6 h-6" />, color: 'text-purple-600', bg: 'bg-purple-50', label: ext.toUpperCase(), isImage: true };
  }
  if (ext === 'pdf') {
    return { icon: <FileText className="w-6 h-6" />, color: 'text-red-500', bg: 'bg-red-50', label: 'PDF', isImage: false };
  }
  if (['xls', 'xlsx', 'csv'].includes(ext)) {
    return { icon: <FileSpreadsheet className="w-6 h-6" />, color: 'text-green-600', bg: 'bg-green-50', label: ext.toUpperCase(), isImage: false };
  }
  return { icon: <File className="w-6 h-6" />, color: 'text-indigo-500', bg: 'bg-indigo-50', label: ext.toUpperCase() || 'FILE', isImage: false };
}

// ─── Drop Panel ───────────────────────────────────────────────────────────────

interface DropPanelProps {
  label: string;
  docType: 'BOM' | 'Drawing';
  file: DroppedFile | null;
  onFile: (f: DroppedFile | null) => void;
}

const DropPanel: React.FC<DropPanelProps> = ({ label, docType, file, onFile }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const accept =
    docType === 'BOM'
      ? '.pdf,.doc,.png,.jpg,.jpeg,.docx,.xls,.xlsx,.csv,.txt,.html,.xml'
      : '.pdf,.png,.jpg,.jpeg,.bmp,.tiff,.tif,.webp,.doc,.docx,.ppt,.pptx';

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const f = files[0];
    const typeInfo = getFileTypeInfo(f);
    const previewUrl = typeInfo.isImage ? URL.createObjectURL(f) : undefined;
    onFile({ file: f, previewUrl });
  };

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (file?.previewUrl) URL.revokeObjectURL(file.previewUrl);
    };
  }, [file?.previewUrl]);

  const onDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const accentColor = docType === 'Drawing' ? 'indigo' : 'emerald';

  const borderClass = dragging
    ? `border-${accentColor}-400 bg-${accentColor}-50/60`
    : `border-gray-200 hover:border-${accentColor}-300 hover:bg-${accentColor}-50/30`;

  return (
    <div className="flex flex-col h-full">
      {/* Label row */}
      <div className="flex items-center gap-2 mb-3">
        <span
          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wide ${
            docType === 'Drawing'
              ? 'bg-indigo-100 text-indigo-700'
              : 'bg-emerald-100 text-emerald-700'
          }`}
        >
          {docType}
        </span>
        <span className="text-sm font-medium text-gray-600">{label}</span>
      </div>

      {file ? (
        /* ── File selected / preview state ── */
        <div className="flex-1 relative rounded-xl border border-gray-200 overflow-hidden bg-gray-50 group min-h-[180px]">
          {file.previewUrl ? (
            /* Image preview */
            <img
              src={file.previewUrl}
              alt={file.file.name}
              className="w-full h-full object-cover"
            />
          ) : (
            /* Non-image file preview */
            (() => {
              const typeInfo = getFileTypeInfo(file.file);
              return (
                <div className="flex flex-col items-center justify-center h-full p-6 gap-3">
                  <div className={`w-16 h-16 rounded-2xl ${typeInfo.bg} flex items-center justify-center shadow-sm`}>
                    <span className={typeInfo.color}>{typeInfo.icon}</span>
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-semibold text-gray-800 truncate max-w-[200px]">{file.file.name}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{(file.file.size / 1024).toFixed(1)} KB</p>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${typeInfo.bg} ${typeInfo.color}`}>
                    {typeInfo.label}
                  </span>
                </div>
              );
            })()
          )}

          {/* Overlay on hover with remove button */}
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all duration-200 flex items-start justify-end p-2">
            <button
              type="button"
              onClick={() => {
                if (file.previewUrl) URL.revokeObjectURL(file.previewUrl);
                onFile(null);
                if (inputRef.current) inputRef.current.value = '';
              }}
              className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 bg-white rounded-full shadow-md text-gray-600 hover:text-red-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* File name bar at bottom */}
          <div className="absolute bottom-0 left-0 right-0 bg-white/90 backdrop-blur-sm px-3 py-2 flex items-center gap-2 border-t border-gray-100">
            <CheckCircle className="w-3.5 h-3.5 text-green-500 flex-shrink-0" />
            <span className="text-xs font-medium text-gray-700 truncate">{file.file.name}</span>
          </div>
        </div>
      ) : (
        /* ── Drop zone ── */
        <div
          onDrop={onDrop}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onClick={() => inputRef.current?.click()}
          className={`flex-1 border-2 border-dashed rounded-xl flex flex-col items-center justify-center cursor-pointer transition-all duration-200 p-8 min-h-[180px] ${borderClass}`}
        >
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            className="sr-only"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <div
            className={`w-12 h-12 rounded-xl mb-3 flex items-center justify-center ${
              docType === 'Drawing' ? 'bg-indigo-50' : 'bg-emerald-50'
            }`}
          >
            <Upload
              className={`w-5 h-5 ${docType === 'Drawing' ? 'text-indigo-500' : 'text-emerald-500'}`}
            />
          </div>
          <p className="text-sm font-medium text-gray-600 text-center">
            <span className={`${docType === 'Drawing' ? 'text-indigo-600' : 'text-emerald-600'} font-semibold`}>
              Link
            </span>{' '}
            or drag and drop
          </p>
          <p className="text-xs text-gray-400 mt-1.5 text-center leading-relaxed">
            {docType === 'BOM'
              ? 'PDF, Excel, PNG, JPG,  Word, CSV, TXT and more'
              : 'PDF, PNG, JPG, TIFF, Word, PowerPoint and more'}
          </p>
        </div>
      )}
    </div>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────

export const VendorNewPurchaseOrder: React.FC = () => {
  const navigate = useNavigate();

  // ── Form state ──
  const [title, setTitle]               = useState('');
  const [description, setDescription]   = useState('');
  const [docMode, setDocMode]           = useState<DocMode>('Both');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [bomFile, setBomFile]           = useState<DroppedFile | null>(null);
  const [drawingFile, setDrawingFile]   = useState<DroppedFile | null>(null);
  const [remarks, setRemarks]           = useState('');
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState('');
  const [loaded, setLoaded]             = useState(false);

  const dropdownRef   = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setLoaded(true); }, []);

  useEffect(() => {
    if (loaded) {
      const t = setTimeout(() => titleInputRef.current?.focus(), 150);
      return () => clearTimeout(t);
    }
  }, [loaded]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!dropdownOpen) return;
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const id = setTimeout(() => document.addEventListener('mousedown', handler), 0);
    return () => {
      clearTimeout(id);
      document.removeEventListener('mousedown', handler);
    };
  }, [dropdownOpen]);

  const docModeOptions: { value: DocMode; label: string; desc: string }[] = [
    { value: 'BOM',     label: 'BOM Only',      desc: 'Bill of Materials document' },
    { value: 'Drawing', label: 'Drawing Only',  desc: 'GA / Engineering drawing'   },
    { value: 'Both',    label: 'BOM + Drawing', desc: 'Both documents together'    },
  ];
  const selected = docModeOptions.find((o) => o.value === docMode)!;

  const isValid = () => {
    if (!title.trim()) return false;
    if ((docMode === 'BOM'     || docMode === 'Both') && !bomFile)     return false;
    if ((docMode === 'Drawing' || docMode === 'Both') && !drawingFile) return false;
    return true;
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!isValid()) return;
    setError('');
    setLoading(true);

    try {
      // 1. Create the PO
      const { data: po } = await api.post('/purchase-orders', {
        title: title.trim(),
        description: description.trim(),
      });

      // 2. Build multipart form — send placeholder blobs for unused slots
      const fd = new FormData();

      if (docMode === 'BOM') {
        fd.append('bom',     bomFile!.file,                                          bomFile!.file.name);
        fd.append('drawing', new Blob(['placeholder'], { type: 'text/plain' }),     '_placeholder_drawing.txt');
      } else if (docMode === 'Drawing') {
        fd.append('bom',     new Blob(['placeholder'], { type: 'text/plain' }),     '_placeholder_bom.txt');
        fd.append('drawing', drawingFile!.file,                                      drawingFile!.file.name);
      } else {
        fd.append('bom',     bomFile!.file,     bomFile!.file.name);
        fd.append('drawing', drawingFile!.file, drawingFile!.file.name);
      }

      if (remarks.trim()) fd.append('remarks', remarks.trim());
      fd.append('doc_mode', docMode);

      await api.post(`/documents/purchase-order/${po.id}`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      navigate(`/vendor/purchase-order/${po.id}`);
    } catch (err: any) {
      const detail = err?.response?.data?.detail ?? err?.message ?? 'An unexpected error occurred.';
      setError(typeof detail === 'string' ? detail : JSON.stringify(detail));
    } finally {
      setLoading(false);
    }
  };

  // Which upload panels to show
  const showBom     = docMode === 'BOM'     || docMode === 'Both';
  const showDrawing = docMode === 'Drawing' || docMode === 'Both';

  return (
    <div
      className="min-h-screen bg-gray-50 transition-opacity duration-500 pb-24"
      style={{ opacity: loaded ? 1 : 0 }}
    >
      {/* ── Page content ── */}
      <div className="max-w-5xl mx-auto px-6 pt-8">

        {/* ── Header row ── */}
        <div className="flex items-center gap-4 mb-8">
          <button
            type="button"
            onClick={() => navigate('/vendor')}
            className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-white border border-transparent hover:border-gray-200 transition-all"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-indigo-600">New Purchase Order</h1>
            <p className="text-sm text-gray-400 mt-0.5">
              Create your purchase order by uploading BOM and drawing files, then submit for vetting.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>

          {/* ── Error banner ── */}
          {error && (
            <div className="flex items-start gap-3 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 mb-5">
              <X className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span className="flex-1">{error}</span>
              <button type="button" onClick={() => setError('')} className="flex-shrink-0 hover:text-red-900">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* ── Main card ── */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-visible">

            {/* Purchase order title */}
            <div className="px-8 pt-8 pb-6 border-b border-gray-100">
              <label htmlFor="po-title" className="block text-sm font-semibold text-gray-700 mb-2">
                Purchase order title
              </label>
              <input
                id="po-title"
                ref={titleInputRef}
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 transition-colors bg-gray-50/50"
                placeholder="Enter a clear title for the purchase order (e.g., Pump Assembly – March 2026)"
              />
            </div>

            {/* Upload section */}
            <div className="px-8 py-6">
              {/* Section header + doc type selector row */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
                <h3 className="text-sm font-semibold text-gray-800 uppercase tracking-widest">
                  UPLOAD DOCUMENTS {docMode === 'Both' ? '( BOM + DRAWING )' : docMode === 'BOM' ? '( BOM )' : '( DRAWING )'}
                </h3>

                {/* Document type dropdown */}
                <div className="relative" ref={dropdownRef}>
                  <button
                    type="button"
                    onClick={() => setDropdownOpen((v) => !v)}
                    className="flex items-center gap-2 px-4 py-2 border border-gray-200 rounded-xl bg-white shadow-sm text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 hover:border-indigo-300 transition-colors min-w-[200px] justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <span className="font-semibold text-gray-800">{selected.label}</span>
                      <span className="text-xs text-gray-400">{selected.desc}</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 flex-shrink-0 ${dropdownOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {dropdownOpen && (
                    <div
                      className="absolute right-0 top-full mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-2xl overflow-hidden"
                      style={{ zIndex: 9999, minWidth: 220 }}
                    >
                      {docModeOptions.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setDocMode(opt.value);
                            setDropdownOpen(false);
                            if (opt.value === 'Drawing') setBomFile(null);
                            if (opt.value === 'BOM')     setDrawingFile(null);
                          }}
                          className={`w-full flex items-center justify-between px-4 py-3 text-left text-sm hover:bg-gray-50 transition-colors ${
                            docMode === opt.value ? 'bg-indigo-50' : ''
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <span className={`font-semibold ${docMode === opt.value ? 'text-indigo-700' : 'text-gray-800'}`}>
                              {opt.label}
                            </span>
                            <span className="text-xs text-gray-400">{opt.desc}</span>
                          </span>
                          {docMode === opt.value && (
                            <CheckCircle className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Upload panels — side by side or single */}
              <div className={`grid gap-6 ${showBom && showDrawing ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 max-w-lg'}`}>
                {showDrawing && (
                  <DropPanel
                    label="Drawing File"
                    docType="Drawing"
                    file={drawingFile}
                    onFile={setDrawingFile}
                  />
                )}
                {showBom && (
                  <DropPanel
                    label="BOM File"
                    docType="BOM"
                    file={bomFile}
                    onFile={setBomFile}
                  />
                )}
              </div>

              {/* Remarks */}
              <div className="mt-6">
                <label htmlFor="po-remarks" className="block text-sm font-semibold text-gray-700 mb-2">
                  Remarks{' '}
                  <span className="text-xs font-normal text-gray-400">( optional )</span>
                </label>
                <input
                  id="po-remarks"
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 transition-colors bg-gray-50/50"
                  placeholder="The document uploaded was related to..."
                />
              </div>
            </div>
          </div>
        </form>
      </div>

      {/* ── Fixed bottom bar — "Upload Documents" button ── */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 shadow-lg">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/vendor')}
            className="px-5 py-2.5 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>

          <div className="flex items-center gap-3">
            {/* Subtle readiness hints */}
            {!isValid() && (
              <p className="text-xs text-gray-400 hidden sm:block">
                {!title.trim()
                  ? 'Enter a title to continue'
                  : showBom && !bomFile
                  ? 'Upload BOM file'
                  : showDrawing && !drawingFile
                  ? 'Upload Drawing file'
                  : ''}
              </p>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading || !isValid()}
              className="inline-flex items-center gap-2.5 px-6 py-2.5 bg-indigo-600 text-white text-sm font-semibold rounded-xl shadow-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              {loading ? (
                <>
                  <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  Creating...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Upload Documents
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};