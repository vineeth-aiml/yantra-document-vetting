import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api';
import {
  ArrowLeft, CheckCircle, XCircle, FileText, Loader2, X,
  Eye, GitCompare, AlertCircle, CheckCheck, MinusCircle, MessageSquare,
  Send, Sparkles, FileDown, FileSpreadsheet, ZoomIn, Trash2, Database
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { OCRResultViewer } from '../components/OCRResultViewer';
import { formatDateTime } from '../utils/date';

// ─── Types ────────────────────────────────────────────────────────────────────
interface ChecklistItem {
  id: number; name: string; required: boolean; options: string[];
}
interface ChecklistCategory {
  id: number; category: string; items: ChecklistItem[];
}
interface CompareResultItem {
  itemId: number; itemName: string; category: string;
  aiSuggestion: string; userResponse: string; match: boolean | null;
}
interface Message {
  id: number; po_id: number; sender_name: string;
  sender_role: string; content: string; version: number | null; created_at: string;
}

// ─── Static Checklists ────────────────────────────────────────────────────────
const initialDrawingChecklist: ChecklistCategory[] = [
  { id: 1, category: "Basic Drawing Requirements", items: [
    { id: 101, name: "Submitted drawing is a GA drawing as per BIS-SP46-2003", required: true, options: ['Yes','No','NA'] }
  ]},
  { id: 2, category: "Title Block Information", items: [
    { id: 201, name: "Title/Equipment description matches PO", required: true, options: ['Yes','No','NA'] },
    { id: 202, name: "Drawing Number is present", required: true, options: ['Yes','No','NA'] },
    { id: 203, name: "Revision Number with details is present", required: true, options: ['Yes','No','NA'] },
    { id: 204, name: "Sheet Number is present", required: true, options: ['Yes','No','NA'] },
    { id: 205, name: "Date is present", required: true, options: ['Yes','No','NA'] },
    { id: 206, name: "Name of Vendor is present", required: true, options: ['Yes','No','NA'] },
    { id: 207, name: "Unit for all dimensions is specified", required: true, options: ['Yes','No','NA'] }
  ]},
  { id: 3, category: "Drawing Completeness", items: [
    { id: 301, name: "Title of the drawing is correct", required: true, options: ['Yes','No','NA'] },
    { id: 302, name: "All sheets of the drawing are numbered correctly", required: true, options: ['Yes','No','NA'] },
    { id: 303, name: "Drawing is complete and covers main assembly and all sub-assemblies", required: true, options: ['Yes','No','NA'] },
    { id: 304, name: "All critical parts are depicted and marked", required: true, options: ['Yes','No','NA'] }
  ]},
  { id: 4, category: "Technical Details Block", items: [
    { id: 401, name: "Design data/operating parameters provided", required: true, options: ['Yes','No','NA'] }
  ]},
  { id: 5, category: "Notes Section Requirements", items: [
    { id: 501, name: "Shock requirements specified", required: false, options: ['Yes','No','NA'] },
    { id: 502, name: "Welding requirements specified", required: false, options: ['Yes','No','NA'] },
    { id: 503, name: "NDT requirements specified", required: false, options: ['Yes','No','NA'] },
    { id: 504, name: "Heat treatment requirements specified", required: false, options: ['Yes','No','NA'] },
    { id: 505, name: "Specific test requirements (functional check, pressure/leak test etc.)", required: false, options: ['Yes','No','NA'] },
    { id: 506, name: "Painting requirements specified", required: false, options: ['Yes','No','NA'] },
    { id: 507, name: "Preservation requirements specified", required: false, options: ['Yes','No','NA'] },
    { id: 508, name: "Surface treatment requirements", required: false, options: ['Yes','No','NA'] },
    { id: 509, name: "Electrical protection requirements", required: false, options: ['Yes','No','NA'] },
    { id: 510, name: "EMI/EMC requirements", required: false, options: ['Yes','No','NA'] },
    { id: 511, name: "Type testing requirements", required: false, options: ['Yes','No','NA'] },
    { id: 512, name: "Weight & CG details", required: false, options: ['Yes','No','NA'] },
    { id: 513, name: "Tolerances & surface finish details", required: false, options: ['Yes','No','NA'] }
  ]},
  { id: 6, category: "Bill of Materials", items: [
    { id: 601, name: "Detailed Bill of Material (DBOM) provided", required: true, options: ['Yes','No','NA'] },
    { id: 602, name: "DBOM specifies assemblies, sub-assemblies and components", required: true, options: ['Yes','No','NA'] }
  ]},
  { id: 7, category: "Traceability", items: [
    { id: 701, name: "Forward and backward traceability maintained", required: true, options: ['Yes','No','NA'] },
    { id: 702, name: "Numbering system follows format: AB-000-000-000-000", required: true, options: ['Yes','No','NA'] },
    { id: 703, name: "Example format followed: AB-007-000-000-000 (Main GA), AB-001-000-000 (Assembly), AB-001-001-000 (Sub-assembly), AB-001-001-001-001 (Component)", required: true, options: ['Yes','No','NA'] }
  ]}
];

const initialBomChecklist: ChecklistCategory[] = [
  { id: 1, category: "DBOM Basic Requirements", items: [
    { id: 101, name: "DBOM is as per the format provided in the QAD-01 R01", required: true, options: ['Yes','No','NA'] }
  ]},
  { id: 2, category: "DBOM Header Information", items: [
    { id: 201, name: "Main GA drawing No is present", required: true, options: ['Yes','No','NA'] }
  ]},
  { id: 3, category: "Assemblies and Sub-assemblies Details", items: [
    { id: 301, name: "Item column is filled", required: true, options: ['Yes','No','NA'] },
    { id: 302, name: "Drawing No. column is filled", required: true, options: ['Yes','No','NA'] },
    { id: 303, name: "Part No. column is filled", required: true, options: ['Yes','No','NA'] },
    { id: 304, name: "Size (Length/Breath/Height/ID/OD/Thickness/Threading) is specified", required: true, options: ['Yes','No','NA'] },
    { id: 305, name: "Material with Grade and specification is provided", required: true, options: ['Yes','No','NA'] },
    { id: 306, name: "Quantity is specified", required: true, options: ['Yes','No','NA'] },
    { id: 307, name: "Source (In-House/Bought-out/COTS/Imported) is indicated", required: true, options: ['Yes','No','NA'] },
    { id: 308, name: "Manufacturing process is mentioned", required: true, options: ['Yes','No','NA'] },
    { id: 309, name: "Critical activities requiring inspection are listed", required: true, options: ['Yes','No','NA'] },
    { id: 310, name: "Requirement of NDT (UT/RT/MPT/DPT)", required: false, options: ['Yes','No','NA'] },
    { id: 311, name: "Marking of Test Zones and Critical Test Zones for NDT", required: false, options: ['Yes','No','NA'] },
    { id: 312, name: "Requirement of Surface finish", required: false, options: ['Yes','No','NA'] },
    { id: 313, name: "Requirement of Eddy current / Hydro / Pneumatic Test etc.", required: false, options: ['Yes','No','NA'] },
    { id: 314, name: "Requirement of static / dynamic balancing", required: false, options: ['Yes','No','NA'] },
    { id: 315, name: "Requirement of functional ET / ESS / Type Tests", required: false, options: ['Yes','No','NA'] },
    { id: 316, name: "All components used during ET are included in DBOM", required: true, options: ['Yes','No','NA'] },
    { id: 317, name: "Linked mating component", required: false, options: ['Yes','No','NA'] },
    { id: 318, name: "Weight", required: false, options: ['Yes','No','NA'] }
  ]}
];

// ─── Doc Preview Card ─────────────────────────────────────────────────────────
// FIX 1: file_path from the API already contains the full path like /uploads/filename
// so we use it directly instead of prepending '/' which caused double-slash //uploads/...
const DocPreviewCard = ({ doc, label }: { doc: any; label: string }) => {
  const [zoomed, setZoomed] = useState(false);
  if (!doc) return null; // FIX 2: return null instead of a placeholder — caller controls rendering

  // Use file_path directly — the backend _doc_url() already returns /uploads/...
  const fileUrl = doc.file_path;
  const ext = doc.file_name.split('.').pop()?.toLowerCase() || '';
  const isImage = ['png','jpg','jpeg','gif','bmp','webp','tiff','tif'].includes(ext);
  const isPdf = ext === 'pdf';
  return (
    <div className="flex-1 min-w-0">
      <p className="text-xs font-semibold text-gray-600 mb-2">{label}</p>
      <div className="relative border border-gray-200 rounded-lg overflow-hidden bg-gray-50 group" style={{ height: 220 }}>
        {isImage && (
          <img src={fileUrl} alt={doc.file_name} className="w-full h-full object-contain" />
        )}
        {isPdf && (
          <iframe src={fileUrl} title={doc.file_name} className="w-full h-full" />
        )}
        {!isImage && !isPdf && (
          <div className="h-full flex flex-col items-center justify-center gap-2">
            <FileText className="w-8 h-8 text-gray-300" />
            <p className="text-xs text-gray-400">.{ext} file</p>
          </div>
        )}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-all flex items-end justify-end p-2 gap-1.5 opacity-0 group-hover:opacity-100">
          <button onClick={() => setZoomed(true)}
            className="p-1.5 bg-white/90 hover:bg-white rounded shadow text-gray-700 transition-colors">
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <a href={fileUrl} target="_blank" rel="noopener noreferrer"
            className="p-1.5 bg-white/90 hover:bg-white rounded shadow text-gray-700 transition-colors">
            <FileDown className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
      <p className="text-[10px] text-gray-400 mt-1 truncate">{doc.file_name}</p>
      {zoomed && (
        <div className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4" onClick={() => setZoomed(false)}>
          <button className="absolute top-4 right-4 text-white p-2 hover:bg-white/10 rounded-full" onClick={() => setZoomed(false)}>
            <X className="w-6 h-6" />
          </button>
          {isImage && <img src={fileUrl} alt={doc.file_name} className="max-w-full max-h-full object-contain rounded-lg" />}
          {isPdf && <iframe src={fileUrl} title={doc.file_name} className="w-full h-full rounded-lg" style={{ maxWidth: '90vw', maxHeight: '90vh' }} />}
        </div>
      )}
    </div>
  );
};

// ─── Response Badge ───────────────────────────────────────────────────────────
const ValueBadge = ({ value }: { value: string }) => {
  if (!value) return null;
  const s = value === 'Yes' ? 'bg-green-100 text-green-800 border-green-200'
    : value === 'No' ? 'bg-red-100 text-red-800 border-red-200'
    : 'bg-gray-100 text-gray-600 border-gray-200';
  return <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold border ${s}`}>{value}</span>;
};

// ─── Version divider shown inside the conversation timeline ──────────────────
const VersionDivider = ({ version }: { version: number }) => (
  <div className="flex items-center gap-2 my-1">
    <div className="flex-1 h-px bg-indigo-100" />
    <span className="text-[10px] font-bold text-indigo-400 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-full whitespace-nowrap">
      Version {version}
    </span>
    <div className="flex-1 h-px bg-indigo-100" />
  </div>
);

// ─── Main Component ───────────────────────────────────────────────────────────
export const VettingPurchaseOrderDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // ── Core state ──────────────────────────────────────────────────────
  const [purchaseOrder, setPurchaseOrder] = useState<any>(null);
  const [loaded, setLoaded] = useState(false);
  const [runningOCR, setRunningOCR] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [selectedVersion, setSelectedVersion] = useState<string>('');
  const [selectedType, setSelectedType] = useState<string>('BOM');

  // ── Modal state ─────────────────────────────────────────────────────
  const [showExtractedPanel, setShowExtractedPanel] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [compareResults, setCompareResults] = useState<CompareResultItem[]>([]);
  const [compareError, setCompareError] = useState<string | null>(null);

  // ── Checklist state ─────────────────────────────────────────────────
  const [checklistResponses, setChecklistResponses] = useState<{ [key: number]: { value: string; remarks: string } }>({});

  // ── NEW: Track whether this doc's checklist was already saved to DB ──
  // Key: `${version}_${docType}` → true if DB has saved/finalised data
  const [dbChecklistLoaded, setDbChecklistLoaded] = useState<{ [key: string]: boolean }>({});
  // Track which doc types have been AI-compared this session (prevent re-run without clearing)
  const [compareRanThisSession, setCompareRanThisSession] = useState<{ [key: string]: boolean }>({});
  // Track clearing state per doc type
  const [clearingDb, setClearingDb] = useState<{ [key: string]: boolean }>({});
  // Track saving/submitting state
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // ── Right-panel tabs ─────────────────────────────────────────────────
  const [rightTab, setRightTab] = useState<'checklist' | 'conversations'>('checklist');

  // ── Conversations state ──────────────────────────────────────────────
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // ── Summary modal ────────────────────────────────────────────────────
  const [showSummaryModal, setShowSummaryModal] = useState(false);

  // ── Confirm clear modal ──────────────────────────────────────────────
  const [showClearConfirm, setShowClearConfirm] = useState<{ docType: string } | null>(null);

  // ── Fetch PO ────────────────────────────────────────────────────────
  const fetchPurchaseOrder = async () => {
    try {
      const res = await api.get(`/purchase-orders/${id}`);
      setPurchaseOrder(res.data);
      if (res.data.documents.length > 0 && !selectedVersion) {
        const firstDoc = res.data.documents[0];
        setSelectedVersion(String(firstDoc.version));
        setSelectedType(firstDoc.doc_type);
      }
    } catch (err) { console.error(err); }
  };

  // ── NEW: Load checklist from DB for current version+type ────────────
  const loadChecklistFromDb = async (version: string, docType: string) => {
    if (!version) return;
    const key = `${version}_${docType}`;
    try {
      const res = await api.get(`/purchase-orders/${id}/checklist-summary/${version}`);
      const docData = res.data.documents?.[docType];
      if (!docData?.checklist?.length) return;

      // Check if any items have been saved/finalised
      const hasSavedData = docData.checklist.some(
        (item: any) => item.value || item.ai_suggested_value
      );
      if (!hasSavedData) return;

      // Map DB checklist items back to the static checklist item IDs
      const activeChecklist = docType === 'BOM' ? initialBomChecklist : initialDrawingChecklist;
      const newResponses: { [key: number]: { value: string; remarks: string } } = {};

      activeChecklist.forEach(category => {
        category.items.forEach(staticItem => {
          // Find matching DB item by question text
          const dbItem = docData.checklist.find(
            (ci: any) => ci.question === staticItem.name
          );
          if (dbItem) {
            const val = dbItem.value || dbItem.ai_suggested_value || '';
            if (val) {
              const normalized = val.toUpperCase();
              const displayVal = normalized === 'YES' ? 'Yes' : normalized === 'NO' ? 'No' : normalized === 'NA' ? 'NA' : val;
              newResponses[staticItem.id] = {
                value: displayVal,
                remarks: dbItem.remarks || '',
              };
            }
          }
        });
      });

      if (Object.keys(newResponses).length > 0) {
        setChecklistResponses(newResponses);
        setDbChecklistLoaded(prev => ({ ...prev, [key]: true }));
      }
    } catch (err) {
      console.error('Failed to load checklist from DB:', err);
    }
  };

  // ── Fetch messages ───────────────────────────────────────────────────
  const fetchMessages = async () => {
    setLoadingMessages(true);
    try {
      const res = await api.get(`/purchase-orders/${id}/messages`);
      setMessages(res.data);
    } catch (err) { console.error('Failed to fetch messages:', err); }
    finally { setLoadingMessages(false); }
  };

  const handleSendMessage = async () => {
    if (!newMessage.trim()) return;
    setSendingMessage(true);
    try {
      await api.post(`/purchase-orders/${id}/messages`, {
        content: newMessage.trim(),
        version: selectedVersion ? Number(selectedVersion) : null,
      });
      setNewMessage('');
      await fetchMessages();
    } catch (err) { console.error('Failed to send message:', err); }
    finally { setSendingMessage(false); }
  };

  useEffect(() => { fetchPurchaseOrder(); }, [id]);
  useEffect(() => { if (purchaseOrder) setLoaded(true); }, [purchaseOrder]);

  // When version or type changes, reset responses and try to load from DB
  useEffect(() => {
    if (!selectedVersion) return;
    const key = `${selectedVersion}_${selectedType}`;
    // Reset responses for this key
    setChecklistResponses({});
    setCompareRanThisSession(prev => ({ ...prev })); // keep other keys
    // Try to load existing DB data
    loadChecklistFromDb(selectedVersion, selectedType);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVersion, selectedType]);

  useEffect(() => {
    if (rightTab === 'conversations') fetchMessages();
  }, [rightTab]);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ── Derived ──────────────────────────────────────────────────────────
  const selectedDoc = purchaseOrder?.documents.find(
    (d: any) => d.version === +selectedVersion && d.doc_type === selectedType
  );
  const bomDoc = purchaseOrder?.documents.find(
    (d: any) => d.version === +selectedVersion && d.doc_type === 'BOM'
  );
  const drawingDoc = purchaseOrder?.documents.find(
    (d: any) => d.version === +selectedVersion && d.doc_type === 'Drawing'
  );
  const activeChecklist = selectedType === 'BOM' ? initialBomChecklist : initialDrawingChecklist;

  const allItems = activeChecklist.flatMap(c => c.items);
  const totalRequired = allItems.filter(i => i.required).length;
  const answeredRequired = allItems.filter(i => i.required && checklistResponses[i.id]?.value).length;
  const totalAnswered = allItems.filter(i => checklistResponses[i.id]?.value).length;
  const progressPct = totalRequired === 0 ? 100 : Math.round((answeredRequired / totalRequired) * 100);
  const hasAllChecklistResponses = () => answeredRequired === totalRequired;

  // ── NEW: Has DB data been saved for current selection? ───────────────
  const currentKey = `${selectedVersion}_${selectedType}`;
  const isDbLoaded = dbChecklistLoaded[currentKey] || false;
  const hasComparedThisSession = compareRanThisSession[currentKey] || false;
  // Can run AI compare only if not already compared this session AND no DB data loaded
  const canRunCompare = !isDbLoaded && !hasComparedThisSession;

  // ── Build version-grouped timeline ──────────────────────────────────
  const historyEvents = (purchaseOrder?.history || [])
    .filter((h: any) => ['Status Changed','Resubmitted','Status Updated','Submitted to Agency','Documents Uploaded'].includes(h.action))
    .map((h: any) => ({
      type: 'system' as const,
      id: `h_${h.id}`,
      text: h.action === 'Resubmitted' ? 'Uploaded new version'
        : h.action === 'Documents Uploaded' ? 'Documents uploaded'
        : `${h.to_status} by ${h.user_name}`,
      created_at: h.created_at,
      version: null as number | null,
    }));

  const rawTimeline = [
    ...messages.map(m => ({ ...m, type: 'message' as const })),
    ...historyEvents,
  ].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  type TimelineEntry =
    | { type: 'message'; id: number; sender_name: string; sender_role: string; content: string; version: number | null; created_at: string }
    | { type: 'system'; id: string; text: string; created_at: string; version: null }
    | { type: 'version_divider'; id: string; version: number };

  const timeline: TimelineEntry[] = [];
  let lastSeenVersion: number | null = null;
  for (const item of rawTimeline) {
    if (item.type === 'message' && item.version != null && item.version !== lastSeenVersion) {
      timeline.push({ type: 'version_divider', id: `vd_${item.version}_${item.id}`, version: item.version });
      lastSeenVersion = item.version;
    }
    timeline.push(item as TimelineEntry);
  }

  // ── Checklist handlers ───────────────────────────────────────────────
  const handleChecklistUpdate = (itemId: number, value: string) =>
    setChecklistResponses(prev => ({ ...prev, [itemId]: { value, remarks: prev[itemId]?.remarks || '' } }));

  const handleChecklistRemarksUpdate = (itemId: number, remarksText: string) =>
    setChecklistResponses(prev => ({ ...prev, [itemId]: { value: prev[itemId]?.value || '', remarks: remarksText } }));

  // ── OCR handler ──────────────────────────────────────────────────────
  const handleRunOCR = async () => {
    if (!selectedDoc) return;
    setRunningOCR(true);
    try {
      const response = await api.post(`/ocr/extract/${selectedDoc.id}`);
      const suggestions = response.data.suggestions || {};
      const cleanedSuggestions: Record<string, string> = {};
      for (const [key, value] of Object.entries(suggestions))
        cleanedSuggestions[key.replace(/\s+/g, ' ').trim().toLowerCase()] = value as string;

      const newResponses = { ...checklistResponses };
      activeChecklist.forEach(category => {
        category.items.forEach(item => {
          const cleanItemName = item.name.replace(/\s+/g, ' ').trim().toLowerCase();
          let matchedValue = cleanedSuggestions[cleanItemName];
          if (!matchedValue) {
            for (const [sk, sv] of Object.entries(cleanedSuggestions)) {
              if ((sk.includes(cleanItemName) || cleanItemName.includes(sk)) &&
                typeof sv === 'string' && ['yes','no','na'].includes(sv.toLowerCase())) {
                matchedValue = sv; break;
              }
            }
          }
          if (matchedValue) {
            const n = matchedValue.trim().toUpperCase();
            if (['YES','NO','NA'].includes(n))
              newResponses[item.id] = { value: n === 'YES' ? 'Yes' : n === 'NO' ? 'No' : 'NA', remarks: checklistResponses[item.id]?.remarks || '' };
          }
        });
      });
      setChecklistResponses(newResponses);
      await fetchPurchaseOrder();
    } catch (err) { console.error('OCR error:', err); }
    finally { setRunningOCR(false); }
  };

  // ── Compare handler ──────────────────────────────────────────────────
  const handleCompareChecklist = async () => {
    if (!selectedDoc) return;
    // NEW: block if already compared or DB data exists
    if (!canRunCompare) return;
    setComparing(true); setCompareError(null);
    try {
      const response = await api.post(`/ocr/compare-checklist/${selectedDoc.id}`);
      const suggestions: Record<string, string> = response.data.suggestions || {};
      const cleanedSuggestions: Record<string, string> = {};
      for (const [key, value] of Object.entries(suggestions))
        cleanedSuggestions[key.replace(/\s+/g, ' ').trim().toLowerCase()] = value;

      const results: CompareResultItem[] = [];
      activeChecklist.forEach(category => {
        category.items.forEach(item => {
          const cleanItemName = item.name.replace(/\s+/g, ' ').trim().toLowerCase();
          let aiValue = cleanedSuggestions[cleanItemName] || '';
          if (!aiValue) {
            for (const [sk, sv] of Object.entries(cleanedSuggestions)) {
              if (sk.includes(cleanItemName) || cleanItemName.includes(sk)) { aiValue = sv; break; }
            }
          }
          const normalizedAI = aiValue ? aiValue.trim().charAt(0).toUpperCase() + aiValue.trim().slice(1).toLowerCase() : 'NA';
          const displayAI = ['Yes','No','NA'].includes(normalizedAI) ? normalizedAI
            : normalizedAI.toUpperCase() === 'YES' ? 'Yes' : normalizedAI.toUpperCase() === 'NO' ? 'No' : 'NA';
          const userResponse = checklistResponses[item.id]?.value || '';
          results.push({ itemId: item.id, itemName: item.name, category: category.category, aiSuggestion: displayAI, userResponse, match: userResponse ? displayAI === userResponse : null });
        });
      });
      setCompareResults(results);
      setShowCompareModal(true);
      // Mark as compared this session
      setCompareRanThisSession(prev => ({ ...prev, [currentKey]: true }));
    } catch (err: any) {
      setCompareError(err?.response?.data?.detail || 'Comparison failed. Please ensure extracted data is available.');
      setShowCompareModal(true);
    } finally { setComparing(false); }
  };

  const handleApplyAISuggestions = () => {
    const newResponses = { ...checklistResponses };
    compareResults.forEach(r => { newResponses[r.itemId] = { value: r.aiSuggestion, remarks: checklistResponses[r.itemId]?.remarks || '' }; });
    setChecklistResponses(newResponses);
    setShowCompareModal(false);
  };

  // ── NEW: Save checklist to DB ────────────────────────────────────────
  const saveChecklistToDb = async (docType: string): Promise<boolean> => {
    if (!selectedVersion) return false;
    const doc = purchaseOrder?.documents.find(
      (d: any) => d.version === +selectedVersion && d.doc_type === docType
    );
    if (!doc) return false;

    const checklist = docType === 'BOM' ? initialBomChecklist : initialDrawingChecklist;
    const responses: any[] = [];

    checklist.forEach(category => {
      category.items.forEach(item => {
        const resp = checklistResponses[item.id];
        // Find the DB checklist item id by matching question text
        const dbItem = doc.checklist?.find((ci: any) => ci.question === item.name);
        responses.push({
          itemId: dbItem?.id || null,
          question: item.name,
          value: resp?.value || '',
          remarks: resp?.remarks || '',
        });
      });
    });

    try {
      await api.post(`/purchase-orders/${id}/save-checklist`, {
        version: +selectedVersion,
        doc_type: docType,
        responses,
      });
      setDbChecklistLoaded(prev => ({ ...prev, [`${selectedVersion}_${docType}`]: true }));
      return true;
    } catch (err) {
      console.error(`Failed to save ${docType} checklist:`, err);
      return false;
    }
  };

  // ── NEW: Clear DB memory for current doc type ────────────────────────
  const handleClearDbMemory = async (docType: string) => {
    const key = `${selectedVersion}_${docType}`;
    setClearingDb(prev => ({ ...prev, [key]: true }));
    try {
      await api.delete(`/purchase-orders/${id}/clear-checklist/${selectedVersion}/${docType}`);
      // Reset local state
      setChecklistResponses({});
      setDbChecklistLoaded(prev => ({ ...prev, [key]: false }));
      setCompareRanThisSession(prev => ({ ...prev, [key]: false }));
      setCompareResults([]);
      await fetchPurchaseOrder();
    } catch (err) {
      console.error('Failed to clear DB memory:', err);
      alert('Failed to clear checklist. Please try again.');
    } finally {
      setClearingDb(prev => ({ ...prev, [key]: false }));
      setShowClearConfirm(null);
    }
  };

  // ── NEW: Build checklistResponses payload for status update ─────────
  const buildChecklistResponsesPayload = () => {
    const allChecklists = [
      { docType: 'BOM', checklist: initialBomChecklist },
      { docType: 'Drawing', checklist: initialDrawingChecklist },
    ];
    const payload: any[] = [];

    allChecklists.forEach(({ docType, checklist }) => {
      const doc = purchaseOrder?.documents.find(
        (d: any) => d.version === +selectedVersion && d.doc_type === docType
      );
      checklist.forEach(category => {
        category.items.forEach(item => {
          const resp = checklistResponses[item.id];
          const dbItem = doc?.checklist?.find((ci: any) => ci.question === item.name);
          payload.push({
            itemId: dbItem?.id || null,
            question: item.name,
            value: resp?.value || '',
            remarks: resp?.remarks || '',
            docType,
          });
        });
      });
    });
    return payload;
  };

  // ── Decision handler ─────────────────────────────────────────────────
  const handleDecision = async (status: string) => {
    if (!hasAllChecklistResponses()) {
      alert('Please provide responses for all required checklist items before making a decision.');
      return;
    }
    setSubmitting(true);
    try {
      // Step 1: Save current checklist to DB (both BOM and Drawing)
      setSavingChecklist(true);
      const bomSaved = await saveChecklistToDb('BOM');
      const drawingSaved = await saveChecklistToDb('Drawing');
      setSavingChecklist(false);

      if (!bomSaved && !drawingSaved) {
        console.warn('Could not save checklists to DB, proceeding with status update anyway');
      }

      // Step 2: Update PO status with checklist responses embedded
      const checklistResponsesPayload = buildChecklistResponsesPayload();
      const payload: any = {
        status,
        remarks,
        checklistResponses: checklistResponsesPayload,
      };
      if (status === 'Returned for Correction' && selectedDoc) {
        payload.version = selectedDoc.version;
      }

      await api.post(`/purchase-orders/${id}/status`, payload);
      navigate('/agency');
    } catch (err) {
      console.error(err);
      alert('Failed to update status. Please try again.');
    } finally {
      setSubmitting(false);
      setSavingChecklist(false);
    }
  };

  // ── Export CSV ───────────────────────────────────────────────────────
  const handleExportExcel = () => {
    const rows = ['#,Category,Checklist Item,Response,Remarks'];
    let rowNum = 1;
    activeChecklist.forEach(cat => {
      cat.items.forEach(item => {
        const resp = checklistResponses[item.id];
        rows.push(`${rowNum++},"${cat.category}","${item.name.replace(/"/g,'""')}","${resp?.value || ''}","${resp?.remarks || ''}"`);
      });
    });
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `checklist_${selectedType}_v${selectedVersion}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  // ── Summary helper ───────────────────────────────────────────────────
  const getSummaryText = () => {
    const yesItems = allItems.filter(i => checklistResponses[i.id]?.value === 'Yes');
    const noItems = allItems.filter(i => checklistResponses[i.id]?.value === 'No');
    const naItems = allItems.filter(i => checklistResponses[i.id]?.value === 'NA');
    const unanswered = allItems.filter(i => !checklistResponses[i.id]?.value);
    return { yesItems, noItems, naItems, unanswered, total: allItems.length };
  };

  if (!purchaseOrder) return <div className="p-8 text-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-400 mx-auto" /></div>;

  const latestDecision = purchaseOrder.history?.find(
    (h: any) => h.action === 'Status Changed' && (h.to_status === 'Approved' || h.to_status === 'Returned for Correction')
  );
  const matchCount = compareResults.filter(r => r.match === true).length;
  const mismatchCount = compareResults.filter(r => r.match === false).length;
  const noResponseCount = compareResults.filter(r => r.match === null).length;

  // FIX 2: Determine which documents actually exist for the selected version
  // so we only render preview slots for uploaded documents
  const hasDrawingDoc = !!drawingDoc;
  const hasBomDoc = !!bomDoc;
  const hasBothDocs = hasDrawingDoc && hasBomDoc;

  let globalRowNum = 0;

  return (
    <div className="space-y-4 max-w-full mx-auto transition-opacity duration-500" style={{ opacity: loaded ? 1 : 0 }}>

      {/* ── Header ────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3">
        <button onClick={() => navigate('/agency')} className="text-gray-500 hover:text-gray-900">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-xl font-bold text-gray-900">{purchaseOrder.title}</h2>
          <p className="text-sm text-gray-500">Vendor: {purchaseOrder.vendor_name}</p>
        </div>
        <div className="ml-auto"><StatusBadge status={purchaseOrder.status} size="sm" /></div>
      </div>

      {latestDecision && (
        <div className={`p-3 rounded-lg border text-sm ${latestDecision.to_status === 'Approved' ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
          <strong>Latest Decision: {latestDecision.to_status}</strong> ({formatDateTime(latestDecision.created_at)})
          {selectedDoc?.agency_remarks && <span className="ml-2 opacity-80">— {selectedDoc.agency_remarks}</span>}
        </div>
      )}

      {/* ── Main 2-column grid ─────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-6 gap-5">

        {/* ═══════════════ LEFT PANEL ═══════════════════════════════════ */}
        <div className="col-span-6 lg:col-span-3 space-y-4">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">

            {/* VERSIONS row */}
            <div className="px-5 py-3 border-b border-gray-100 bg-gray-50">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">Versions</p>
              <select value={selectedVersion} onChange={e => setSelectedVersion(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 bg-white outline-none">
                {([...new Set(purchaseOrder.documents.map((d: any) => String(d.version)))] as string[])
                  .sort()
                  .map(v => <option key={v} value={v}>Version {v}</option>)}
              </select>
            </div>

            {/* UPLOAD DOCUMENTS header */}
            <div className="px-5 pt-4 pb-2">
              <p className="text-xs font-bold text-gray-600 uppercase tracking-wide">
                {/* FIX 2: Show label reflecting what was actually uploaded */}
                Upload Documents ({hasBothDocs ? 'BOM + Drawing' : hasDrawingDoc ? 'Drawing' : hasBomDoc ? 'BOM' : 'None'})
              </p>
            </div>

            {/* FIX 2: Side-by-side document previews — only render slots that have a document */}
            <div className="px-5 pb-4 flex gap-4">
              {hasDrawingDoc && <DocPreviewCard doc={drawingDoc} label="Drawing File" />}
              {hasBomDoc && <DocPreviewCard doc={bomDoc} label="BOM File" />}
              {/* Fallback when no documents exist for this version */}
              {!hasDrawingDoc && !hasBomDoc && (
                <div className="flex-1 border border-dashed border-gray-200 rounded-lg h-52 flex items-center justify-center bg-gray-50">
                  <p className="text-xs text-gray-400">No documents uploaded for this version</p>
                </div>
              )}
            </div>

            {/* AI Extraction section */}
            <div className="mx-5 mb-5 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-1.5 bg-indigo-100 rounded-lg flex-shrink-0">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                </div>
                <p className="text-xs text-indigo-700 leading-relaxed">
                  AI will automatically analyse the {selectedType} and fill the checklist. You can review and modify the results.
                </p>
              </div>

              {/* BOM / Drawing selector */}
              <div className="flex gap-2">
                {['BOM','Drawing'].map(t => (
                  <button key={t} onClick={() => setSelectedType(t)}
                    className={`px-4 py-1.5 text-xs font-semibold rounded-full border transition-all ${
                      selectedType === t ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-300 hover:border-indigo-300 hover:text-indigo-600'
                    }`}>{t}</button>
                ))}
              </div>

              {/* ── NEW: DB status banner ───────────────────────────── */}
              {isDbLoaded && (
                <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  <Database className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                  <p className="text-xs text-emerald-700 font-medium flex-1">
                    Checklist loaded from database — AI compare is locked to prevent overwrite.
                  </p>
                  <button
                    onClick={() => setShowClearConfirm({ docType: selectedType })}
                    disabled={clearingDb[currentKey]}
                    className="flex items-center gap-1 px-2.5 py-1 bg-white border border-red-300 text-red-600 hover:bg-red-50 rounded text-[11px] font-semibold transition-colors disabled:opacity-50"
                  >
                    {clearingDb[currentKey] ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                    Clear DB Memory
                  </button>
                </div>
              )}

              {/* ── NEW: Session compare banner (compared but not yet saved to DB) */}
              {!isDbLoaded && hasComparedThisSession && (
                <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  <GitCompare className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                  <p className="text-xs text-amber-700 font-medium flex-1">
                    AI comparison already run this session. Apply suggestions or proceed to decision.
                  </p>
                  <button
                    onClick={() => setShowClearConfirm({ docType: selectedType })}
                    disabled={clearingDb[currentKey]}
                    className="flex items-center gap-1 px-2.5 py-1 bg-white border border-amber-300 text-amber-700 hover:bg-amber-50 rounded text-[11px] font-semibold transition-colors disabled:opacity-50"
                  >
                    {clearingDb[currentKey] ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                    Reset &amp; Re-run
                  </button>
                </div>
              )}

              {/* Analyze button */}
              <button onClick={handleRunOCR} disabled={runningOCR || !selectedDoc}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                {runningOCR ? <><Loader2 className="w-4 h-4 animate-spin" /> Processing…</> : <><Sparkles className="w-4 h-4" /> AI Checklist Evaluation</>}
              </button>

              {/* View Extracted Data + Compare Checklist */}
              {selectedDoc?.ocrResult && (
                <div className="flex gap-2 flex-wrap">
                  <button onClick={() => setShowExtractedPanel(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-white border border-indigo-300 text-indigo-700 hover:bg-indigo-50 rounded-lg text-xs font-semibold shadow-sm transition-colors">
                    <Eye className="w-3.5 h-3.5" /> View Extracted Data
                  </button>
                  {/* ── NEW: Compare Checklist locked if already compared or DB loaded */}
                  <div className="relative group">
                    <button
                      onClick={canRunCompare ? handleCompareChecklist : undefined}
                      disabled={comparing || !canRunCompare}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold shadow-sm transition-colors disabled:cursor-not-allowed ${
                        canRunCompare
                          ? 'bg-white border border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                          : 'bg-gray-100 border border-gray-200 text-gray-400 cursor-not-allowed'
                      }`}
                    >
                      {comparing ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Comparing…</> : <><GitCompare className="w-3.5 h-3.5" /> Compare Checklist</>}
                    </button>
                    {!canRunCompare && (
                      <div className="absolute bottom-full mb-1 left-0 bg-gray-800 text-white text-[10px] rounded px-2 py-1 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                        {isDbLoaded ? 'Clear DB memory to re-run' : 'Already compared this session — reset to re-run'}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Remarks bubbles */}
              {selectedDoc && (selectedDoc.vendor_remarks || purchaseOrder.submissions?.[0]?.agency_remarks || selectedDoc.agency_remarks) && (
                <div className="space-y-2 pt-1">
                  {selectedDoc.vendor_remarks && (
                    <div className="bg-blue-50 border border-blue-100 rounded-lg px-3 py-2">
                      <p className="text-[10px] text-blue-500 font-semibold mb-0.5">Vendor Remarks</p>
                      <p className="text-xs text-blue-800">"{selectedDoc.vendor_remarks}"</p>
                    </div>
                  )}
                  {purchaseOrder.submissions?.[0]?.agency_remarks && (
                    <div className="bg-green-50 border border-green-100 rounded-lg px-3 py-2">
                      <p className="text-[10px] text-green-500 font-semibold mb-0.5">Agency Remarks</p>
                      <p className="text-xs text-green-800">"{purchaseOrder.submissions[0].agency_remarks}"</p>
                    </div>
                  )}
                  {selectedDoc.agency_remarks && (
                    <div className="bg-purple-50 border border-purple-100 rounded-lg px-3 py-2">
                      <p className="text-[10px] text-purple-500 font-semibold mb-0.5">Agency Remarks</p>
                      <p className="text-xs text-purple-800">"{selectedDoc.agency_remarks}"</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ═══════════════ RIGHT PANEL ══════════════════════════════════ */}
        <div className="col-span-6 lg:col-span-3 flex flex-col gap-4">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col"
            style={{ height: 'calc(100vh - 200px)', minHeight: 600 }}>

            {/* Tabs */}
            <div className="flex border-b border-gray-200">
              <button onClick={() => setRightTab('checklist')}
                className={`flex items-center gap-2 px-6 py-3.5 text-sm font-semibold border-b-2 transition-colors ${
                  rightTab === 'checklist' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}>
                Checklist
                {isDbLoaded && (
                  <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-full font-bold">DB</span>
                )}
              </button>
              <button onClick={() => setRightTab('conversations')}
                className={`flex items-center gap-2 px-6 py-3.5 text-sm font-semibold border-b-2 transition-colors ${
                  rightTab === 'conversations' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}>
                Conversations
                {messages.length > 0 && (
                  <span className="text-[10px] bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded-full font-bold">{messages.length}</span>
                )}
              </button>
            </div>

            {/* ════════════ CHECKLIST TAB ════════════════════════════════ */}
            {rightTab === 'checklist' && (
              <>
                {/* Header row */}
                <div className="px-5 pt-4 pb-2 flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-gray-900">
                        {selectedType === 'BOM' ? 'BOM Checklist' : 'Drawing BOM Checklist'}
                      </h3>
                      {isDbLoaded && (
                        <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-50 border border-emerald-200 text-emerald-700 px-2 py-0.5 rounded-full font-semibold">
                          <Database className="w-2.5 h-2.5" /> Loaded from DB
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1.5">
                      <span className="text-xs text-gray-500">
                        <strong className="text-gray-800">{totalAnswered}/{allItems.length}</strong> Completed ({progressPct}%)
                      </span>
                      <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden w-24">
                        <div className={`h-full rounded-full transition-all duration-500 ${progressPct === 100 ? 'bg-green-500' : 'bg-indigo-500'}`}
                          style={{ width: `${progressPct}%` }} />
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1.5 flex-wrap">
                    <button onClick={() => setShowSummaryModal(true)}
                      className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border border-gray-300 rounded text-gray-700 hover:bg-gray-50 transition-colors">
                      Generate Summary
                    </button>
                    <button onClick={handleExportExcel}
                      className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border border-green-300 rounded text-green-700 hover:bg-green-50 transition-colors">
                      <FileSpreadsheet className="w-3 h-3" /> Export Excel
                    </button>
                    {/* ── NEW: Inline clear button in header for quick access ── */}
                    {(isDbLoaded || hasComparedThisSession) && purchaseOrder.status !== 'Approved' && (
                      <button
                        onClick={() => setShowClearConfirm({ docType: selectedType })}
                        disabled={clearingDb[currentKey]}
                        className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border border-red-200 rounded text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                      >
                        {clearingDb[currentKey] ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                        Clear DB
                      </button>
                    )}
                  </div>
                </div>

                {/* Table header */}
                <div className="grid grid-cols-[40px_1fr_120px] gap-0 px-5 py-2 border-y border-gray-100 bg-gray-50">
                  <span className="text-[11px] font-bold text-gray-400">#</span>
                  <span className="text-[11px] font-bold text-gray-400">Checklist Item</span>
                  <span className="text-[11px] font-bold text-gray-400 text-right">Response</span>
                </div>

                {/* Table rows */}
                <div className="flex-1 overflow-y-auto">
                  {activeChecklist.map(category => (
                    <React.Fragment key={category.id}>
                      <div className="px-5 py-2 bg-gray-50 border-b border-gray-100">
                        <span className="text-[11px] font-bold text-indigo-600 uppercase tracking-wide">{category.category}</span>
                      </div>
                      {category.items.map(item => {
                        globalRowNum++;
                        const rowNum = globalRowNum;
                        const response = checklistResponses[item.id];
                        const currentValue = response?.value || '';
                        const currentRemarks = response?.remarks || '';
                        const isAnswered = !!currentValue;

                        return (
                          <div key={item.id}
                            className="grid grid-cols-[40px_1fr_120px] gap-0 px-5 py-3 border-b border-gray-100 hover:bg-gray-50/50 transition-colors">
                            <div className="flex items-start pt-0.5">
                              <span className="text-xs font-semibold text-gray-400">{rowNum}</span>
                            </div>
                            <div className="pr-3 space-y-1.5">
                              <div className="flex items-start gap-1.5">
                                {isAnswered
                                  ? <CheckCircle className="w-3.5 h-3.5 text-green-500 mt-0.5 flex-shrink-0" />
                                  : <div className={`w-3.5 h-3.5 mt-0.5 rounded-full border-2 flex-shrink-0 ${item.required ? 'border-red-300' : 'border-gray-300'}`} />
                                }
                                <span className="text-xs text-gray-800 leading-relaxed">
                                  {item.name}
                                  {item.required && !currentValue && purchaseOrder.status !== 'Approved' && (
                                    <span className="ml-0.5 text-red-500 font-bold">*</span>
                                  )}
                                </span>
                              </div>
                              {purchaseOrder.status !== 'Approved' && (
                                <input type="text" value={currentRemarks}
                                  onChange={e => handleChecklistRemarksUpdate(item.id, e.target.value)}
                                  placeholder="Remarks (optional)"
                                  className="w-full px-2 py-1 text-[11px] border border-gray-200 rounded focus:ring-1 focus:ring-indigo-400 focus:border-indigo-400 outline-none text-gray-600 placeholder-gray-300"
                                />
                              )}
                              {purchaseOrder.status === 'Approved' && currentRemarks && (
                                <p className="text-[11px] text-gray-400 italic">{currentRemarks}</p>
                              )}
                            </div>
                            <div className="flex items-start justify-end gap-1 pt-0.5">
                              {item.options.map(val => {
                                const isSelected = currentValue === val;
                                const selectedClass =
                                  val === 'Yes' ? 'bg-green-500 text-white border-green-500' :
                                  val === 'No'  ? 'bg-red-500 text-white border-red-500' :
                                                  'bg-gray-400 text-white border-gray-400';
                                const unselectedClass =
                                  val === 'Yes' ? 'bg-white text-green-600 border-green-300 hover:bg-green-50' :
                                  val === 'No'  ? 'bg-white text-red-500 border-red-300 hover:bg-red-50' :
                                                  'bg-white text-gray-500 border-gray-300 hover:bg-gray-100';
                                return (
                                  <button key={val}
                                    onClick={() => purchaseOrder.status !== 'Approved' && handleChecklistUpdate(item.id, val)}
                                    disabled={purchaseOrder.status === 'Approved'}
                                    className={`px-2 py-1 text-[10px] font-bold rounded border transition-all ${isSelected ? selectedClass : unselectedClass} ${purchaseOrder.status === 'Approved' ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}>
                                    {val === 'NA' ? 'N/A' : val.toUpperCase()}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </React.Fragment>
                  ))}
                  {(() => { globalRowNum = 0; return null; })()}

                  {/* Decision section */}
                  {purchaseOrder.status !== 'Approved' && (
                    <div className="p-5 border-t border-gray-200 bg-gray-50/50">
                      {/* ── NEW: Saving status indicator ── */}
                      {savingChecklist && (
                        <div className="flex items-center gap-2 mb-3 p-2 bg-blue-50 border border-blue-100 rounded-lg">
                          <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                          <p className="text-xs text-blue-700 font-medium">Saving checklist to database…</p>
                        </div>
                      )}
                      {hasAllChecklistResponses() && (
                        <div className="flex items-center gap-2 mb-4">
                          <CheckCircle className="w-5 h-5 text-green-500" />
                          <div>
                            <p className="text-sm font-bold text-gray-900">Review Complete</p>
                            <p className="text-xs text-gray-500">
                              All checklist items reviewed. Approving or returning will save the checklist to database for the vendor to view.
                            </p>
                          </div>
                        </div>
                      )}
                      {!hasAllChecklistResponses() && (
                        <p className="text-xs text-amber-600 mb-3">
                          Complete all required (*) items to enable decision buttons.
                          <span className="ml-1 font-semibold">({answeredRequired}/{totalRequired} done)</span>
                        </p>
                      )}
                      <div className="mb-3">
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Remarks</label>
                        <textarea value={remarks} onChange={e => setRemarks(e.target.value)} rows={2}
                          placeholder="Enter remarks if any"
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 outline-none resize-none" />
                      </div>
                      <div className="flex gap-3">
                        <button
                          onClick={() => handleDecision('Approved')}
                          disabled={!hasAllChecklistResponses() || submitting}
                          className="flex-1 py-2.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm flex items-center justify-center gap-2">
                          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                          Approve
                        </button>
                        <button
                          onClick={() => handleDecision('Returned for Correction')}
                          disabled={!remarks || !hasAllChecklistResponses() || submitting}
                          className="flex-1 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm flex items-center justify-center gap-2">
                          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                          Return
                        </button>
                      </div>
                    </div>
                  )}
                  {!selectedDoc && <p className="text-sm text-gray-400 text-center py-10">No document selected.</p>}
                </div>
              </>
            )}

            {/* ════════════ CONVERSATIONS TAB ════════════════════════════ */}
            {rightTab === 'conversations' && (
              <div className="flex flex-col flex-1 overflow-hidden">
                {/* Sub-header */}
                <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">Conversations</h3>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Messaging for Version {selectedVersion} — visible to both agency and vendor
                    </p>
                  </div>
                  {messages.length > 0 && (
                    <span className="text-xs text-gray-400">{messages.length} message{messages.length !== 1 ? 's' : ''}</span>
                  )}
                </div>

                {/* Messages area */}
                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                  {loadingMessages ? (
                    <div className="flex items-center justify-center h-full">
                      <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
                    </div>
                  ) : timeline.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full gap-3 text-gray-300">
                      <MessageSquare className="w-12 h-12" />
                      <p className="text-sm">No messages yet</p>
                      <p className="text-xs text-gray-400 text-center">Start a conversation — messages are visible to the vendor too.</p>
                    </div>
                  ) : (
                    timeline.map((item: any) => {
                      if (item.type === 'version_divider') {
                        return <VersionDivider key={item.id} version={item.version} />;
                      }
                      if (item.type === 'system') {
                        return (
                          <div key={item.id} className="flex items-center gap-3">
                            <div className="flex-1 h-px bg-gray-200" />
                            <span className="text-[11px] text-gray-400 whitespace-nowrap px-2">{item.text}</span>
                            <div className="flex-1 h-px bg-gray-200" />
                          </div>
                        );
                      }
                      const isAgency = item.sender_role === 'VettingAgency';
                      return (
                        <div key={item.id} className={`flex ${isAgency ? 'justify-end' : 'justify-start'} gap-2.5`}>
                          {!isAgency && (
                            <div className="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0 mt-1">
                              <span className="text-[10px] font-bold text-gray-500">{item.sender_name?.[0] || 'V'}</span>
                            </div>
                          )}
                          <div className={`flex flex-col ${isAgency ? 'items-end' : 'items-start'} max-w-[78%]`}>
                            <div className={`rounded-2xl px-4 py-2.5 ${
                              isAgency
                                ? 'bg-blue-100 text-gray-800 rounded-tr-sm'
                                : 'bg-gray-100 text-gray-800 rounded-tl-sm border border-gray-200'
                            }`}>
                              <div className="flex items-center gap-2 mb-1">
                                <span className="text-[11px] font-bold text-gray-700">{item.sender_name}</span>
                                {item.version && (
                                  <span className="text-[9px] bg-indigo-100 text-indigo-600 px-1.5 py-0.5 rounded-full font-semibold">v{item.version}</span>
                                )}
                                <span className="text-[10px] text-gray-400">{formatDateTime(item.created_at)}</span>
                              </div>
                              <p className="text-sm leading-relaxed">{item.content}</p>
                            </div>
                          </div>
                          {isAgency && (
                            <div className="w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center flex-shrink-0 mt-1">
                              <span className="text-[10px] font-bold text-indigo-600">{item.sender_name?.[0] || 'A'}</span>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Message input */}
                <div className="border-t border-gray-200 px-4 py-3 bg-gray-50">
                  <div className="flex gap-2 items-end">
                    <textarea value={newMessage} onChange={e => setNewMessage(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); } }}
                      placeholder="Type a message… (Enter to send)"
                      rows={2} className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-xl resize-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 outline-none bg-white"
                    />
                    <button onClick={handleSendMessage} disabled={sendingMessage || !newMessage.trim()}
                      className="p-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm flex-shrink-0">
                      {sendingMessage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ═══════════════ MODAL: Extracted Data ════════════════════════════ */}
      {showExtractedPanel && selectedDoc?.ocrResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-bold text-gray-900">Extracted Data</h3>
              <button onClick={() => setShowExtractedPanel(false)}
                className="p-1 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              <OCRResultViewer markdown={selectedDoc.ocrResult.markdown_output} />
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════ MODAL: Compare Checklist ═════════════════════════ */}
      {showCompareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-gray-50">
              <div className="flex items-center gap-3">
                <GitCompare className="w-5 h-5 text-emerald-600" />
                <h3 className="text-lg font-bold text-gray-900">Checklist Comparison</h3>
                <span className="text-xs text-gray-400">AI suggestions vs. your responses</span>
              </div>
              <button onClick={() => setShowCompareModal(false)}
                className="p-1 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-full">
                <X className="w-6 h-6" />
              </button>
            </div>
            {compareError ? (
              <div className="flex-1 flex items-center justify-center p-8">
                <div className="text-center max-w-md">
                  <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-3" />
                  <p className="text-gray-700 font-medium mb-1">Comparison Failed</p>
                  <p className="text-sm text-gray-500">{compareError}</p>
                  <button onClick={() => setShowCompareModal(false)} className="mt-4 px-4 py-2 bg-gray-100 text-gray-700 rounded-md text-sm">Close</button>
                </div>
              </div>
            ) : (
              <>
                <div className="px-6 py-3 bg-gray-50 border-b border-gray-200 flex items-center gap-6 text-sm flex-wrap">
                  <span className="flex items-center gap-1.5 text-emerald-700"><CheckCheck className="w-4 h-4" /><strong>{matchCount}</strong> Matches</span>
                  <span className="flex items-center gap-1.5 text-red-600"><XCircle className="w-4 h-4" /><strong>{mismatchCount}</strong> Mismatches</span>
                  <span className="flex items-center gap-1.5 text-gray-500"><MinusCircle className="w-4 h-4" /><strong>{noResponseCount}</strong> Not responded</span>
                  <span className="ml-auto text-xs text-gray-400">Total: {compareResults.length}</span>
                </div>
                <div className="flex-1 overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-gray-100 z-10">
                      <tr>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-600 w-[40%]">Checklist Item</th>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-600 w-[20%]">Category</th>
                        <th className="text-center px-4 py-2.5 text-xs font-semibold text-gray-600 w-[15%]">AI Suggestion</th>
                        <th className="text-center px-4 py-2.5 text-xs font-semibold text-gray-600 w-[15%]">Your Response</th>
                        <th className="text-center px-4 py-2.5 text-xs font-semibold text-gray-600 w-[10%]">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {compareResults.map(result => (
                        <tr key={result.itemId}
                          className={`hover:bg-gray-50 ${result.match === false ? 'bg-red-50/40' : result.match === true ? 'bg-emerald-50/30' : ''}`}>
                          <td className="px-4 py-3 text-gray-800 text-xs">{result.itemName}</td>
                          <td className="px-4 py-3 text-gray-500 text-xs">{result.category}</td>
                          <td className="px-4 py-3 text-center"><ValueBadge value={result.aiSuggestion} /></td>
                          <td className="px-4 py-3 text-center">
                            {result.userResponse ? <ValueBadge value={result.userResponse} /> : <span className="text-xs text-gray-400">—</span>}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {result.match === true && <CheckCheck className="w-4 h-4 text-emerald-500 mx-auto" />}
                            {result.match === false && <XCircle className="w-4 h-4 text-red-500 mx-auto" />}
                            {result.match === null && <MinusCircle className="w-4 h-4 text-gray-300 mx-auto" />}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between bg-gray-50 gap-3">
                  <p className="text-xs text-gray-400">Applying AI suggestions will overwrite your current responses.</p>
                  <div className="flex gap-3">
                    <button onClick={() => setShowCompareModal(false)}
                      className="px-4 py-2 text-sm text-gray-600 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">Close</button>
                    <button onClick={handleApplyAISuggestions}
                      className="flex items-center gap-2 px-4 py-2 text-sm text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm">
                      <CheckCheck className="w-4 h-4" /> Apply All AI Suggestions
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════ MODAL: Generate Summary ══════════════════════════ */}
      {showSummaryModal && (() => {
        const { yesItems, noItems, naItems, unanswered, total } = getSummaryText();
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-xl max-h-[80vh] flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
                <h3 className="text-lg font-bold text-gray-900">Checklist Summary</h3>
                <button onClick={() => setShowSummaryModal(false)} className="p-1 text-gray-500 hover:bg-gray-100 rounded-full"><X className="w-5 h-5" /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                <div className="grid grid-cols-4 gap-3">
                  {[['Total', total, 'bg-gray-100 text-gray-700'],['Yes', yesItems.length, 'bg-green-100 text-green-800'],['No', noItems.length, 'bg-red-100 text-red-800'],['Unanswered', unanswered.length, 'bg-amber-100 text-amber-800']].map(([label, count, cls]) => (
                    <div key={label as string} className={`rounded-lg p-3 text-center ${cls as string}`}>
                      <p className="text-2xl font-bold">{count as number}</p>
                      <p className="text-xs font-medium">{label as string}</p>
                    </div>
                  ))}
                </div>
                {noItems.length > 0 && (
                  <div>
                    <p className="text-xs font-bold text-red-600 mb-2">Items marked NO ({noItems.length})</p>
                    <ul className="space-y-1">{noItems.map(i => <li key={i.id} className="text-xs text-gray-700 flex gap-2"><span className="text-red-400">✕</span>{i.name}</li>)}</ul>
                  </div>
                )}
                {unanswered.filter(i => i.required).length > 0 && (
                  <div>
                    <p className="text-xs font-bold text-amber-600 mb-2">Required items still unanswered</p>
                    <ul className="space-y-1">{unanswered.filter(i => i.required).map(i => <li key={i.id} className="text-xs text-gray-700 flex gap-2"><span className="text-amber-400">○</span>{i.name}</li>)}</ul>
                  </div>
                )}
              </div>
              <div className="px-6 py-4 border-t border-gray-100">
                <button onClick={() => setShowSummaryModal(false)}
                  className="w-full py-2 bg-gray-900 text-white rounded-lg text-sm font-semibold hover:bg-gray-800">Close</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ═══════════════ MODAL: Confirm Clear DB Memory ═══════════════════ */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5 text-red-600" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-gray-900 mb-1">Clear DB Memory?</h3>
                <p className="text-sm text-gray-600 mb-1">
                  This will permanently delete all saved checklist values and remarks for{' '}
                  <strong>{showClearConfirm.docType}</strong> — Version {selectedVersion}.
                </p>
                <p className="text-xs text-red-600 font-medium">
                  The OCR cache will also be cleared, allowing a fresh AI comparison. This cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowClearConfirm(null)}
                className="flex-1 py-2.5 rounded-lg border border-gray-300 text-gray-700 text-sm font-semibold hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleClearDbMemory(showClearConfirm.docType)}
                disabled={clearingDb[currentKey]}
                className="flex-1 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-bold disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
              >
                {clearingDb[currentKey] ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                Yes, Clear
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};