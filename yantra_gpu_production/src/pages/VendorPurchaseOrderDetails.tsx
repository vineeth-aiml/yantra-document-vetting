import React, {
  useEffect,
  useState,
  useMemo,
  useRef,
  useCallback,
} from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../services/api";
import {
  ArrowLeft,
  UploadCloud,
  Send,
  FileText,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Eye,
  X,
  Calendar,
  User,
  Download,
  CheckCircle,
  ArrowUpDown,
  Search,
  ChevronRight,
  ChevronLeft,
  History,
  ClipboardList,
  Minus,
  RefreshCw,
  MessageSquare,
  Loader2,
  CheckCheck,
  XCircle,
  ShieldCheck,
  ShieldAlert,
  Clock,
  Info,
  ChevronDown as CollapseIcon,
} from "lucide-react";
import { StatusBadge } from "../components/StatusBadge";
import { formatDateTime } from "../utils/date";
import { PreviewDialog } from "../components/PreviewDialog";

// ─── Static Checklist Definitions (mirrored from agency side) ────────────────

const DRAWING_CHECKLIST_CATEGORIES = [
  {
    category: "Basic Drawing Requirements",
    items: ["Submitted drawing is a GA drawing as per BIS-SP46-2003"],
  },
  {
    category: "Title Block Information",
    items: [
      "Title/Equipment description matches PO",
      "Drawing Number is present",
      "Revision Number with details is present",
      "Sheet Number is present",
      "Date is present",
      "Name of Vendor is present",
      "Unit for all dimensions is specified",
    ],
  },
  {
    category: "Drawing Completeness",
    items: [
      "Title of the drawing is correct",
      "All sheets of the drawing are numbered correctly",
      "Drawing is complete and covers main assembly and all sub-assemblies",
      "All critical parts are depicted and marked",
    ],
  },
  {
    category: "Technical Details Block",
    items: ["Design data/operating parameters provided"],
  },
  {
    category: "Notes Section Requirements",
    items: [
      "Shock requirements specified",
      "Welding requirements specified",
      "NDT requirements specified",
      "Heat treatment requirements specified",
      "Specific test requirements (functional check, pressure/leak test etc.)",
      "Painting requirements specified",
      "Preservation requirements specified",
      "Surface treatment requirements",
      "Electrical protection requirements",
      "EMI/EMC requirements",
      "Type testing requirements",
      "Weight & CG details",
      "Tolerances & surface finish details",
    ],
  },
  {
    category: "Bill of Materials",
    items: [
      "Detailed Bill of Material (DBOM) provided",
      "DBOM specifies assemblies, sub-assemblies and components",
    ],
  },
  {
    category: "Traceability",
    items: [
      "Forward and backward traceability maintained",
      "Numbering system follows format: AB-000-000-000-000",
      "Example format followed: AB-007-000-000-000 (Main GA), AB-001-000-000 (Assembly), AB-001-001-000 (Sub-assembly), AB-001-001-001-001 (Component)",
    ],
  },
];

const BOM_CHECKLIST_CATEGORIES = [
  {
    category: "DBOM Basic Requirements",
    items: ["DBOM is as per the format provided in the QAD-01 R01"],
  },
  {
    category: "DBOM Header Information",
    items: ["Main GA drawing No is present"],
  },
  {
    category: "Assemblies and Sub-assemblies Details",
    items: [
      "Item column is filled",
      "Drawing No. column is filled",
      "Part No. column is filled",
      "Size (Length/Breath/Height/ID/OD/Thickness/Threading) is specified",
      "Material with Grade and specification is provided",
      "Quantity is specified",
      "Source (In-House/Bought-out/COTS/Imported) is indicated",
      "Manufacturing process is mentioned",
      "Critical activities requiring inspection are listed",
      "Requirement of NDT (UT/RT/MPT/DPT)",
      "Marking of Test Zones and Critical Test Zones for NDT",
      "Requirement of Surface finish",
      "Requirement of Eddy current / Hydro / Pneumatic Test etc.",
      "Requirement of static / dynamic balancing",
      "Requirement of functional ET / ESS / Type Tests",
      "All components used during ET are included in DBOM",
      "Linked mating component",
      "Weight",
    ],
  },
];

// Flat lists for legacy compatibility
const DRAWING_CHECKLIST_QUESTIONS = DRAWING_CHECKLIST_CATEGORIES.flatMap(
  (c) => c.items
);
const BOM_CHECKLIST_QUESTIONS = BOM_CHECKLIST_CATEGORIES.flatMap(
  (c) => c.items
);

// ─── Constants & Types ───────────────────────────────────────────────────────
const ROWS_PER_PAGE = 10;

// ── NEW: Upload doc mode type ──
type DocMode = "BOM" | "Drawing" | "Both";

type SortKey = "version" | "uploaded_at" | "vendor_remarks" | "agency_remarks";
type SortDir = "asc" | "desc";
type ChecklistFilter = "all" | "yes" | "no" | "na" | "pending";

type RightPanelMode = "history" | "checklist" | "conversations";

interface Message {
  id: number;
  po_id: number;
  sender_name: string;
  sender_role: string;
  content: string;
  version: number | null;
  created_at: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function toFileUrl(filePath: string): string {
  if (!filePath) return "";
  if (filePath.startsWith("/uploads/")) return filePath;
  if (filePath.startsWith("uploads/")) return `/${filePath}`;
  return `/uploads/${filePath}`;
}

function getFileIcon(fileName: string): {
  bg: string;
  text: string;
  label: string;
} {
  const ext = (fileName || "").split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf")
    return { bg: "bg-red-100", text: "text-red-600", label: "PDF" };
  if (["xls", "xlsx"].includes(ext))
    return { bg: "bg-green-100", text: "text-green-600", label: "XLS" };
  if (["doc", "docx"].includes(ext))
    return { bg: "bg-blue-100", text: "text-blue-600", label: "DOC" };
  return {
    bg: "bg-gray-100",
    text: "text-gray-600",
    label: ext.toUpperCase() || "FILE",
  };
}

// Normalise value from DB (could be "YES", "Yes", "yes" etc.)
function normaliseValue(val?: string | null): "YES" | "NO" | "NA" | null {
  if (!val) return null;
  const u = val.trim().toUpperCase();
  if (u === "YES") return "YES";
  if (u === "NO") return "NO";
  if (u === "NA") return "NA";
  return null;
}

function ValueBadge({ val }: { val?: string | null }) {
  const n = normaliseValue(val);
  if (!n)
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-400 border border-gray-200">
        <Clock className="w-2.5 h-2.5" /> Pending
      </span>
    );
  if (n === "YES")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-green-100 text-green-700 border border-green-200">
        <CheckCircle className="w-2.5 h-2.5" /> YES
      </span>
    );
  if (n === "NO")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 text-red-700 border border-red-200">
        <XCircle className="w-2.5 h-2.5" /> NO
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-200 text-gray-600 border border-gray-300">
      <Minus className="w-2.5 h-2.5" /> N/A
    </span>
  );
}

// Small badge shown inside the version table row
function ChecklistStatusPill({
  status,
}: {
  status: "approved" | "returned" | "saved" | "none";
}) {
  if (status === "approved")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-100 text-green-700 border border-green-200">
        <ShieldCheck className="w-2.5 h-2.5" /> Approved
      </span>
    );
  if (status === "returned")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-200">
        <ShieldAlert className="w-2.5 h-2.5" /> Returned
      </span>
    );
  if (status === "saved")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700 border border-indigo-200">
        <ClipboardList className="w-2.5 h-2.5" /> Evaluated
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-400 border border-gray-200">
      <Clock className="w-2.5 h-2.5" /> Pending
    </span>
  );
}

// ─── Version divider for conversation timeline ────────────────────────────────
const VersionDivider = ({ version }: { version: number }) => (
  <div className="flex items-center gap-2 my-1">
    <div className="flex-1 h-px bg-indigo-100" />
    <span className="text-[10px] font-bold text-indigo-400 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-full whitespace-nowrap">
      Version {version}
    </span>
    <div className="flex-1 h-px bg-indigo-100" />
  </div>
);

// ─── Derive checklist decision status from DB items ──────────────────────────
function deriveChecklistStatus(
  summaryData: any,
  docType: "BOM" | "Drawing"
): "approved" | "returned" | "saved" | "none" {
  const docData = summaryData?.documents?.[docType];
  if (!docData?.checklist?.length) return "none";
  const finalisedValues = docData.checklist
    .map((i: any) => i.agency_finalised)
    .filter(Boolean);
  if (!finalisedValues.length) return "none";
  if (finalisedValues.some((v: string) => v === "Approved")) return "approved";
  if (finalisedValues.some((v: string) => v === "Returned for Correction"))
    return "returned";
  if (finalisedValues.some((v: string) => v === "Saved")) return "saved";
  return "none";
}

// ─── Main Component ───────────────────────────────────────────────────────────
export const VendorPurchaseOrderDetails = () => {
  const { id: paramId } = useParams();
  const navigate = useNavigate();

  const drawingInputRef = useRef<HTMLInputElement>(null);
  const bomInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [purchaseOrder, setPurchaseOrder] = useState<any>({});
  const [loaded, setLoaded] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [bomFile, setBomFile] = useState<File | null>(null);
  const [drawingFile, setDrawingFile] = useState<File | null>(null);
  const [remarks, setRemarks] = useState("");
  const [uploading, setUploading] = useState(false);
  const [expandedVersions, setExpandedVersions] = useState<Set<string>>(
    new Set(["1"])
  );
  const [openPreview, setOpenPreview] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortConfig, setSortConfig] = useState<{
    key: SortKey;
    dir: SortDir;
  } | null>(null);

  const [rightPanelMode, setRightPanelMode] =
    useState<RightPanelMode>("history");

  // ── NEW: Upload doc mode (only relevant when Returned for Correction) ──
  const [uploadDocMode, setUploadDocMode] = useState<DocMode>("Both");

  // ── Checklist state ──
  const [checklistVersion, setChecklistVersion] = useState<number | null>(null);
  const [checklistDocType, setChecklistDocType] = useState<"BOM" | "Drawing">(
    "Drawing"
  );
  const [checklistFilter, setChecklistFilter] =
    useState<ChecklistFilter>("all");
  const [checklistSearch, setChecklistSearch] = useState("");
  const [checklistSummaryData, setChecklistSummaryData] = useState<any>(null);
  const [loadingChecklist, setLoadingChecklist] = useState(false);

  // ── NEW: cache checklist summaries per version to avoid re-fetching ──
  const checklistCacheRef = useRef<Record<number, any>>({});

  // ── NEW: collapsed categories in checklist ──
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(
    new Set()
  );

  // ── Conversations state ──
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [sendingMessage, setSendingMessage] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [conversationVersion, setConversationVersion] = useState<
    number | null
  >(null);

  // ── Inline editing state ──
  const [editingRemarksVersion, setEditingRemarksVersion] = useState<
    string | null
  >(null);
  const [newVendorRemarks, setNewVendorRemarks] = useState("");

  const fetchPurchaseOrder = useCallback(async () => {
    if (!paramId) return;
    try {
      setFetchError(null);
      const res = await api.get(`/purchase-orders/${paramId}`);
      const data = {
        ...res.data,
        documents: Array.isArray(res.data.documents) ? res.data.documents : [],
        history: Array.isArray(res.data.history) ? res.data.history : [],
        submissions: Array.isArray(res.data.submissions)
          ? res.data.submissions
          : [],
      };
      setPurchaseOrder(data);
    } catch (err: any) {
      console.error("Failed to fetch purchase order:", err);
      const msg =
        err?.response?.data?.detail ||
        err?.message ||
        "Failed to load purchase order.";
      setFetchError(msg);
    } finally {
      setLoaded(true);
    }
  }, [paramId]);

  const fetchMessages = useCallback(async () => {
    if (!paramId) return;
    setLoadingMessages(true);
    try {
      const res = await api.get(`/purchase-orders/${paramId}/messages`);
      setMessages(res.data);
    } catch (err) {
      console.error("Failed to fetch messages:", err);
    } finally {
      setLoadingMessages(false);
    }
  }, [paramId]);

  // ── NEW: fetch checklist summary with in-memory cache ──
  const fetchChecklistSummary = useCallback(
    async (version: number, forceRefresh = false) => {
      if (!paramId) return;
      // Use cache unless force-refresh
      if (!forceRefresh && checklistCacheRef.current[version]) {
        setChecklistSummaryData(checklistCacheRef.current[version]);
        return;
      }
      setLoadingChecklist(true);
      try {
        const res = await api.get(
          `/purchase-orders/${paramId}/checklist-summary/${version}`
        );
        checklistCacheRef.current[version] = res.data;
        setChecklistSummaryData(res.data);
      } catch (err) {
        console.error("Failed to fetch checklist summary:", err);
        setChecklistSummaryData(null);
      } finally {
        setLoadingChecklist(false);
      }
    },
    [paramId]
  );

  useEffect(() => {
    if (paramId) {
      fetchPurchaseOrder();
    } else {
      setPurchaseOrder({
        documents: [],
        history: [],
        submissions: [],
        status: "Draft",
        required_version: 0,
      });
      setLoaded(true);
    }
  }, [paramId, fetchPurchaseOrder]);

  useEffect(() => {
    if (rightPanelMode === "conversations") fetchMessages();
  }, [rightPanelMode, fetchMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (rightPanelMode === "checklist" && checklistVersion != null) {
      fetchChecklistSummary(checklistVersion);
    }
  }, [rightPanelMode, checklistVersion, fetchChecklistSummary]);

  // Re-fetch when doc type changes (same version, different doc)
  useEffect(() => {
    if (rightPanelMode === "checklist" && checklistVersion != null) {
      // Data is already in cache for the version; just re-render
      if (checklistCacheRef.current[checklistVersion]) {
        setChecklistSummaryData(checklistCacheRef.current[checklistVersion]);
      }
    }
    // Reset filter when switching doc type
    setChecklistFilter("all");
    setChecklistSearch("");
  }, [checklistDocType]);

  // ── Handlers ──
  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate based on selected doc mode
    const needsBom = uploadDocMode === "BOM" || uploadDocMode === "Both";
    const needsDrawing = uploadDocMode === "Drawing" || uploadDocMode === "Both";

    if (needsBom && !bomFile) {
      alert("Please select a BOM file.");
      return;
    }
    if (needsDrawing && !drawingFile) {
      alert("Please select a Drawing file.");
      return;
    }

    setUploading(true);
    const formData = new FormData();

    // Send placeholder blob for the unused slot so backend always receives both keys
    if (needsBom && bomFile) {
      formData.append("bom", bomFile);
    } else {
      formData.append(
        "bom",
        new Blob(["placeholder"], { type: "text/plain" }),
        "_placeholder_bom.txt"
      );
    }

    if (needsDrawing && drawingFile) {
      formData.append("drawing", drawingFile);
    } else {
      formData.append(
        "drawing",
        new Blob(["placeholder"], { type: "text/plain" }),
        "_placeholder_drawing.txt"
      );
    }

    if (remarks) formData.append("remarks", remarks);
    formData.append("doc_mode", uploadDocMode);

    try {
      if (!paramId) {
        const { data } = await api.post("/purchase-orders", {
          title: "New Purchase Order",
          description: "",
        });
        await api.post(`/documents/purchase-order/${data.id}`, formData);
        navigate(`/vendor/purchase-order/${data.id}`);
      } else {
        await api.post(`/documents/purchase-order/${paramId}`, formData);
        setBomFile(null);
        setDrawingFile(null);
        setRemarks("");
        if (drawingInputRef.current) drawingInputRef.current.value = "";
        if (bomInputRef.current) bomInputRef.current.value = "";
        // Clear cache so new version shows correct empty state
        checklistCacheRef.current = {};
        await fetchPurchaseOrder();
      }
    } catch (err: any) {
      console.error("Upload failed:", err);
      const msg =
        err?.response?.data?.detail || "Upload failed. Please try again.";
      alert(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitToAgency = async () => {
    try {
      await api.post(`/purchase-orders/${paramId}/submit`);
      setShowSuccessToast(true);
      setTimeout(() => setShowSuccessToast(false), 5000);
      await fetchPurchaseOrder();
    } catch (err: any) {
      console.error("Submit failed:", err);
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.error ||
        "Failed to submit";
      alert(msg);
    }
  };

  const handleSort = (key: SortKey) => {
    setSortConfig((prev) =>
      prev?.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" }
    );
    setCurrentPage(1);
  };

  const handleViewChecklist = (version: number) => {
    // Force refresh cache for this version to get latest DB state
    checklistCacheRef.current[version] = null;
    setChecklistVersion(version);
    setChecklistDocType("Drawing");
    setChecklistFilter("all");
    setChecklistSearch("");
    setCollapsedCategories(new Set());
    setChecklistSummaryData(null);
    setRightPanelMode("checklist");
  };

  const handleRefreshChecklist = () => {
    if (checklistVersion == null) return;
    checklistCacheRef.current[checklistVersion] = null;
    fetchChecklistSummary(checklistVersion, true);
  };

  const handleOpenConversations = (version?: number) => {
    const docs = purchaseOrder?.documents ?? [];
    const latestVersion = docs.length
      ? Math.max(...docs.map((d: any) => d.version))
      : null;
    setConversationVersion(version ?? latestVersion);
    setRightPanelMode("conversations");
  };

  const handleCloseRightPanel = () => setRightPanelMode("history");

  const toggleVersion = (version: string) => {
    setExpandedVersions((prev) => {
      const next = new Set(prev);
      if (next.has(version)) next.delete(version);
      else next.add(version);
      return next;
    });
  };

  const toggleCategory = (cat: string) => {
    setCollapsedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const handleSendMessage = async () => {
    if (!newMessage.trim() || !paramId) return;
    setSendingMessage(true);
    try {
      await api.post(`/purchase-orders/${paramId}/messages`, {
        content: newMessage.trim(),
        version: conversationVersion,
      });
      setNewMessage("");
      await fetchMessages();
    } catch (err) {
      console.error("Failed to send message:", err);
    } finally {
      setSendingMessage(false);
    }
  };

  const handleSaveRemarks = async (version: string) => {
    const versionDocs = groupedDocs[version];
    const docIds = [
      versionDocs?.["BOM"]?.id,
      versionDocs?.["Drawing"]?.id,
    ].filter(Boolean);
    try {
      await Promise.all(
        docIds.map((docId) =>
          api.put(`/documents/${docId}/remarks`, {
            vendor_remarks: newVendorRemarks,
          })
        )
      );
      setEditingRemarksVersion(null);
      setNewVendorRemarks("");
      await fetchPurchaseOrder();
    } catch (err: any) {
      alert("Failed to update remarks. Please try again.");
    }
  };

  // ── File Preview Component ──
  const FilePreview = ({
    file,
    onRemove,
  }: {
    file: File | null;
    onRemove: (e: React.MouseEvent) => void;
  }) => {
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    useEffect(() => {
      if (file && file.type.startsWith("image/")) {
        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
      } else setPreviewUrl(null);
    }, [file]);
    if (!file) return null;
    const icon = getFileIcon(file.name);
    if (previewUrl) {
      return (
        <div className="relative w-full h-full min-h-[180px] bg-gray-50 rounded-lg overflow-hidden group border border-gray-200">
          <button
            onClick={onRemove}
            className="absolute top-2 right-2 p-1.5 bg-red-500 text-white rounded-full hover:bg-red-600 z-10 opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
          >
            <X className="w-4 h-4" />
          </button>
          <img
            src={previewUrl}
            alt={file.name}
            className="w-full h-full object-cover"
          />
        </div>
      );
    }
    return (
      <div className="relative w-full h-full min-h-[180px] bg-gray-50 rounded-lg flex flex-col items-center justify-center p-4 border border-gray-200 group">
        <button
          onClick={onRemove}
          className="absolute top-2 right-2 p-1.5 bg-red-500 text-white rounded-full hover:bg-red-600 z-10 opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
        >
          <X className="w-4 h-4" />
        </button>
        <div
          className={`w-16 h-16 rounded-xl ${icon.bg} flex items-center justify-center mb-3 shadow-sm`}
        >
          <span className={`text-xl font-bold ${icon.text}`}>{icon.label}</span>
        </div>
        <p className="text-sm font-semibold text-gray-800 text-center truncate w-full">
          {file.name}
        </p>
        <p className="text-[11px] text-gray-500 mt-1">
          {(file.size / 1024).toFixed(1)} KB
        </p>
      </div>
    );
  };

  // ── Derived values ──
  const documents: any[] = purchaseOrder.documents ?? [];
  const history: any[] = purchaseOrder.history ?? [];

  // ── CHANGED: Upload section only shown when "Returned for Correction"
  //    (not on a fresh Draft — those already have docs from the New PO flow)
  const canUpload = purchaseOrder.status === "Returned for Correction";

  const lastVersion = documents.length
    ? Math.max(...documents.map((d: any) => d.version))
    : 0;
  const lastVersionDocs = documents.filter(
    (d: any) => d.version === lastVersion
  );

  // ── CHANGED: Allow submit on fresh Draft as soon as documents exist.
  //    Removed the `lastVersion > required_version` gate — that gate was
  //    preventing submit right after the New PO flow redirects here.
  const canSubmit =
    (purchaseOrder.status === "Draft" ||
      purchaseOrder.status === "Returned for Correction") &&
    lastVersionDocs.length >= 1; // at least one doc uploaded

  const groupedDocs = useMemo(() => {
    return documents.reduce((acc: any, doc: any) => {
      if (!acc[doc.version]) acc[doc.version] = {};
      acc[doc.version][doc.doc_type] = doc;
      return acc;
    }, {} as Record<string, Record<string, any>>);
  }, [documents]);

  const toggleExpandAll = () => {
    const allVersions = Object.keys(groupedDocs);
    setExpandedVersions(
      expandedVersions.size === allVersions.length
        ? new Set()
        : new Set(allVersions)
    );
  };

  const isAllExpanded =
    Object.keys(groupedDocs).length > 0 &&
    expandedVersions.size === Object.keys(groupedDocs).length;

  const filteredVersions = useMemo(() => {
    const versions = Object.keys(groupedDocs).sort(
      (a, b) => parseInt(b) - parseInt(a)
    );
    if (!searchQuery.trim()) return versions;
    const q = searchQuery.toLowerCase();
    return versions.filter((v) => {
      const docs = groupedDocs[v];
      const text = [
        docs["BOM"]?.vendor_remarks,
        docs["Drawing"]?.vendor_remarks,
        docs["BOM"]?.agency_remarks,
        docs["Drawing"]?.agency_remarks,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return text.includes(q) || `version ${v}`.includes(q);
    });
  }, [groupedDocs, searchQuery]);

  const sortedVersions = useMemo(() => {
    if (!sortConfig) return filteredVersions;
    return [...filteredVersions].sort((a, b) => {
      const docsA = groupedDocs[a];
      const docsB = groupedDocs[b];
      if (sortConfig.key === "version") {
        const n = parseInt(a) - parseInt(b);
        return sortConfig.dir === "asc" ? n : -n;
      }
      let valA = "";
      let valB = "";
      if (sortConfig.key === "uploaded_at") {
        valA =
          docsA["BOM"]?.uploaded_at || docsA["Drawing"]?.uploaded_at || "";
        valB =
          docsB["BOM"]?.uploaded_at || docsB["Drawing"]?.uploaded_at || "";
      } else if (sortConfig.key === "vendor_remarks") {
        valA =
          docsA["BOM"]?.vendor_remarks || docsA["Drawing"]?.vendor_remarks || "";
        valB =
          docsB["BOM"]?.vendor_remarks || docsB["Drawing"]?.vendor_remarks || "";
      } else if (sortConfig.key === "agency_remarks") {
        valA =
          docsA["BOM"]?.agency_remarks || docsA["Drawing"]?.agency_remarks || "";
        valB =
          docsB["BOM"]?.agency_remarks || docsB["Drawing"]?.agency_remarks || "";
      }
      return sortConfig.dir === "asc"
        ? valA.localeCompare(valB)
        : valB.localeCompare(valA);
    });
  }, [filteredVersions, sortConfig, groupedDocs]);

  const totalPages = Math.max(
    1,
    Math.ceil(sortedVersions.length / ROWS_PER_PAGE)
  );
  const paginatedVersions = sortedVersions.slice(
    (currentPage - 1) * ROWS_PER_PAGE,
    currentPage * ROWS_PER_PAGE
  );

  // ── NEW: Checklist logic — category-grouped from DB ──────────────────
  const activeCategories =
    checklistDocType === "Drawing"
      ? DRAWING_CHECKLIST_CATEGORIES
      : BOM_CHECKLIST_CATEGORIES;

  const checklistDbItemMap = useMemo(() => {
    if (!checklistSummaryData) return {} as Record<string, any>;
    const docData = checklistSummaryData.documents?.[checklistDocType];
    if (!docData) return {};
    const map: Record<string, any> = {};
    (docData.checklist || []).forEach((item: any) => {
      map[item.question] = item;
    });
    return map;
  }, [checklistSummaryData, checklistDocType]);

  // Flat list of all items with their DB values
  const allChecklistItems = useMemo(() => {
    let idx = 0;
    return activeCategories.flatMap((cat) =>
      cat.items.map((q) => {
        idx++;
        const db = checklistDbItemMap[q];
        return {
          idx,
          category: cat.category,
          question: q,
          value: db?.value || db?.ai_suggested_value || null,
          remarks: db?.remarks || null,
          finalised: db?.agency_finalised || null,
        };
      })
    );
  }, [activeCategories, checklistDbItemMap]);

  const yesCount = allChecklistItems.filter(
    (i) => normaliseValue(i.value) === "YES"
  ).length;
  const noCount = allChecklistItems.filter(
    (i) => normaliseValue(i.value) === "NO"
  ).length;
  const naCount = allChecklistItems.filter(
    (i) => normaliseValue(i.value) === "NA"
  ).length;
  const pendingCount = allChecklistItems.filter(
    (i) => !normaliseValue(i.value)
  ).length;
  const totalCount = allChecklistItems.length;
  const answeredCount = yesCount + noCount + naCount;
  const completionPct =
    totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;

  const filteredChecklistItems = useMemo(() => {
    let items = allChecklistItems;
    if (checklistFilter !== "all") {
      items = items.filter((i) => {
        const n = normaliseValue(i.value);
        if (checklistFilter === "yes") return n === "YES";
        if (checklistFilter === "no") return n === "NO";
        if (checklistFilter === "na") return n === "NA";
        if (checklistFilter === "pending") return !n;
        return true;
      });
    }
    if (checklistSearch.trim()) {
      items = items.filter((i) =>
        i.question.toLowerCase().includes(checklistSearch.toLowerCase())
      );
    }
    return items;
  }, [allChecklistItems, checklistFilter, checklistSearch]);

  // Group filtered items back into categories for display
  const groupedFilteredItems = useMemo(() => {
    const map: Record<string, typeof filteredChecklistItems> = {};
    filteredChecklistItems.forEach((item) => {
      if (!map[item.category]) map[item.category] = [];
      map[item.category].push(item);
    });
    return map;
  }, [filteredChecklistItems]);

  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const strokeDash = circumference - (completionPct / 100) * circumference;

  // Derive overall checklist status for current doc type
  const checklistDecisionStatus = useMemo(
    () => deriveChecklistStatus(checklistSummaryData, checklistDocType),
    [checklistSummaryData, checklistDocType]
  );

  // ── Build version-grouped conversation timeline ──
  type TimelineEntry =
    | {
        type: "message";
        id: number;
        sender_name: string;
        sender_role: string;
        content: string;
        version: number | null;
        created_at: string;
      }
    | { type: "version_divider"; id: string; version: number };

  const conversationTimeline = useMemo((): TimelineEntry[] => {
    const sorted = [...messages].sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
    const result: TimelineEntry[] = [];
    let lastVersion: number | null = null;
    for (const msg of sorted) {
      if (msg.version != null && msg.version !== lastVersion) {
        result.push({
          type: "version_divider",
          id: `vd_${msg.version}_${msg.id}`,
          version: msg.version,
        });
        lastVersion = msg.version;
      }
      result.push({ type: "message", ...msg });
    }
    return result;
  }, [messages]);

  const totalMessages = messages.length;

  const SortTh = ({
    label,
    sortKey,
  }: {
    label: string;
    sortKey: SortKey;
  }) => (
    <th
      className="px-4 py-3 text-left text-xs font-semibold text-indigo-600 uppercase tracking-wider cursor-pointer select-none whitespace-nowrap"
      onClick={() => handleSort(sortKey)}
    >
      <span className="flex items-center gap-1">
        {label}
        <ArrowUpDown className="w-3 h-3 opacity-60" />
      </span>
    </th>
  );

  // ── NEW: Derive checklist status per version (for table badge) ──
  const versionChecklistStatus = useMemo(() => {
    const result: Record<string, "approved" | "returned" | "saved" | "none"> =
      {};
    documents.forEach((doc: any) => {
      const v = String(doc.version);
      if (result[v] && result[v] !== "none") return; // already set a non-none
      const finalisedValues = (doc.checklist || [])
        .map((i: any) => i.agency_finalised)
        .filter(Boolean);
      if (!finalisedValues.length) {
        if (!result[v]) result[v] = "none";
        return;
      }
      if (finalisedValues.some((fv: string) => fv === "Approved"))
        result[v] = "approved";
      else if (
        finalisedValues.some((fv: string) => fv === "Returned for Correction")
      )
        result[v] = "returned";
      else if (finalisedValues.some((fv: string) => fv === "Saved"))
        result[v] = "saved";
      else if (!result[v]) result[v] = "none";
    });
    return result;
  }, [documents]);

  // ── Doc mode options for the upload section ──
  const docModeOptions: { value: DocMode; label: string; desc: string }[] = [
    { value: "Both",    label: "BOM + Drawing", desc: "Both documents" },
    { value: "BOM",     label: "BOM Only",      desc: "Bill of Materials" },
    { value: "Drawing", label: "Drawing Only",  desc: "GA / Engineering drawing" },
  ];

  if (!loaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="inline-block w-8 h-8 border-3 border-indigo-500 border-t-transparent rounded-full animate-spin mb-3" />
          <p className="text-sm text-gray-500">Loading purchase order...</p>
        </div>
      </div>
    );
  }

  if (fetchError && !purchaseOrder) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white border border-red-200 rounded-xl p-8 max-w-md text-center shadow-sm">
          <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-6 h-6 text-red-500" />
          </div>
          <h3 className="text-base font-semibold text-gray-900 mb-1">
            Failed to load purchase order
          </h3>
          <p className="text-sm text-gray-500 mb-4">{fetchError}</p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => navigate("/vendor")}
              className="px-4 py-2 text-sm border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50"
            >
              Go Back
            </button>
            <button
              onClick={fetchPurchaseOrder}
              className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!purchaseOrder) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-sm text-gray-400">No purchase order data.</p>
      </div>
    );
  }

  // Derived helper for upload section
  const showBomUpload = uploadDocMode === "BOM" || uploadDocMode === "Both";
  const showDrawingUpload = uploadDocMode === "Drawing" || uploadDocMode === "Both";

  // ── Render ──
  return (
    <div className="space-y-6 max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 animate-fadeIn">
      {fetchError && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center gap-3 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{fetchError}</span>
          <button
            onClick={fetchPurchaseOrder}
            className="ml-auto text-red-600 hover:underline flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      )}

      {showSuccessToast && (
        <div className="fixed top-6 right-6 z-50 flex items-start gap-3 bg-white border border-green-200 shadow-xl rounded-xl p-4 max-w-xs">
          <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
            <CheckCircle className="w-5 h-5 text-green-600" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900">
              Submitted Successfully
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              Your purchase order has been submitted to the vetting agency.
            </p>
          </div>
          <button
            onClick={() => setShowSuccessToast(false)}
            className="ml-auto text-gray-400 hover:text-gray-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => navigate("/vendor")}
            className="text-gray-500 hover:text-gray-900"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-indigo-700">View PO</h2>
            <p className="text-sm text-gray-500">
              {canUpload
                ? "Upload revised documents and resubmit for vetting."
                : "Review your purchase order and submit to the vetting agency."}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => handleOpenConversations()}
            className={`relative flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-semibold transition-colors ${
              rightPanelMode === "conversations"
                ? "bg-indigo-600 text-white border-indigo-600"
                : "bg-white text-indigo-600 border-indigo-300 hover:bg-indigo-50"
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            Messages
            {totalMessages > 0 && (
              <span className="absolute -top-1.5 -right-1.5 text-[10px] bg-indigo-600 text-white w-4 h-4 flex items-center justify-center rounded-full font-bold">
                {totalMessages > 9 ? "9+" : totalMessages}
              </span>
            )}
          </button>
          <StatusBadge status={purchaseOrder.status} size="lg" />
        </div>
      </div>

      <PreviewDialog
        fileUrl={openPreview}
        onClose={() => setOpenPreview(null)}
      />

      {/* Main grid */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 pb-28">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-3 space-y-6">
          {/* PO Title */}
          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Purchase order title
            </label>
            <div className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700">
              {purchaseOrder.title || "Untitled"}
            </div>
          </div>

          {/* ── Upload section — only shown when Returned for Correction ── */}
          {canUpload && (
            <div className="bg-white border border-red-200 rounded-xl p-6 shadow-sm">
              {/* Section header + doc-mode selector row */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5">
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <ShieldAlert className="w-4 h-4 text-red-500" />
                    <h3 className="text-sm font-semibold text-gray-900 uppercase tracking-wide">
                      Upload Revised Documents
                    </h3>
                  </div>
                  <p className="text-xs text-red-600 ml-6">
                    This PO was returned for correction. Upload the revised files below.
                  </p>
                </div>

                {/* Doc mode toggle */}
                <div className="flex bg-gray-100 rounded-xl p-1 gap-1 flex-shrink-0">
                  {docModeOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setUploadDocMode(opt.value);
                        // Clear files that are no longer needed
                        if (opt.value === "Drawing") {
                          setBomFile(null);
                          if (bomInputRef.current) bomInputRef.current.value = "";
                        }
                        if (opt.value === "BOM") {
                          setDrawingFile(null);
                          if (drawingInputRef.current) drawingInputRef.current.value = "";
                        }
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                        uploadDocMode === opt.value
                          ? "bg-white text-indigo-700 shadow-sm"
                          : "text-gray-500 hover:text-gray-700"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleUpload} className="space-y-5">
                <div
                  className={`grid gap-4 ${
                    showBomUpload && showDrawingUpload
                      ? "grid-cols-1 md:grid-cols-2"
                      : "grid-cols-1"
                  }`}
                >
                  {/* Drawing dropzone */}
                  {showDrawingUpload && (
                    <div>
                      <p className="text-xs font-medium text-gray-600 mb-2 flex items-center gap-1.5">
                        <span className="inline-block w-2 h-2 rounded-full bg-indigo-400" />
                        Drawing File
                      </p>
                      <div className="border-2 border-dashed border-gray-300 rounded-xl hover:border-indigo-400 transition-colors min-h-[200px] bg-gray-50/50 relative">
                        <input
                          ref={drawingInputRef}
                          type="file"
                          onChange={(e) =>
                            setDrawingFile(e.target.files?.[0] || null)
                          }
                          className="hidden"
                          id="drawing-upload"
                          accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx"
                        />
                        <label
                          htmlFor="drawing-upload"
                          className="cursor-pointer flex flex-col items-center justify-center min-h-[200px] p-4 w-full h-full"
                        >
                          {drawingFile ? (
                            <FilePreview
                              file={drawingFile}
                              onRemove={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setDrawingFile(null);
                                if (drawingInputRef.current)
                                  drawingInputRef.current.value = "";
                              }}
                            />
                          ) : (
                            <>
                              <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center mb-2">
                                <UploadCloud className="w-6 h-6 text-indigo-500" />
                              </div>
                              <p className="text-sm text-gray-600">
                                <span className="text-indigo-600 font-medium">
                                  Click
                                </span>{" "}
                                or drag and drop
                              </p>
                              <p className="text-xs text-gray-400 mt-1">
                                PDF, PNG, JPG or DOC (max 10 MB)
                              </p>
                            </>
                          )}
                        </label>
                      </div>
                    </div>
                  )}

                  {/* BOM dropzone */}
                  {showBomUpload && (
                    <div>
                      <p className="text-xs font-medium text-gray-600 mb-2 flex items-center gap-1.5">
                        <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
                        BOM File
                      </p>
                      <div className="border-2 border-dashed border-gray-300 rounded-xl hover:border-emerald-400 transition-colors min-h-[200px] bg-gray-50/50 relative">
                        <input
                          ref={bomInputRef}
                          type="file"
                          onChange={(e) =>
                            setBomFile(e.target.files?.[0] || null)
                          }
                          className="hidden"
                          id="bom-upload"
                          accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx"
                        />
                        <label
                          htmlFor="bom-upload"
                          className="cursor-pointer flex flex-col items-center justify-center min-h-[200px] p-4 w-full h-full"
                        >
                          {bomFile ? (
                            <FilePreview
                              file={bomFile}
                              onRemove={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setBomFile(null);
                                if (bomInputRef.current)
                                  bomInputRef.current.value = "";
                              }}
                            />
                          ) : (
                            <>
                              <div className="w-12 h-12 bg-emerald-50 rounded-xl flex items-center justify-center mb-2">
                                <UploadCloud className="w-6 h-6 text-emerald-500" />
                              </div>
                              <p className="text-sm text-gray-600">
                                <span className="text-emerald-600 font-medium">
                                  Click
                                </span>{" "}
                                or drag and drop
                              </p>
                              <p className="text-xs text-gray-400 mt-1">
                                PDF, PNG, JPG or XLS (max 10 MB)
                              </p>
                            </>
                          )}
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    Remarks (optional)
                  </label>
                  <textarea
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 text-sm resize-none"
                    rows={2}
                    placeholder="Notes about the revised documents..."
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={
                      uploading ||
                      (showBomUpload && !bomFile) ||
                      (showDrawingUpload && !drawingFile)
                    }
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white font-medium rounded-lg shadow-md hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <UploadCloud className="w-4 h-4" />
                    {uploading ? "Uploading..." : "Upload Documents"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Document Versions Table */}
          <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100">
              <h3 className="text-sm font-semibold text-gray-900 uppercase tracking-wide mb-4">
                Document Versions
              </h3>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <button
                  onClick={toggleExpandAll}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-indigo-300 text-indigo-600 rounded-lg text-sm font-medium hover:bg-indigo-50 transition-colors w-fit"
                >
                  {isAllExpanded ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                  {isAllExpanded ? "Collapse All" : "Expand All"}
                </button>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search version, remarks..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-indigo-500 focus:border-indigo-500 w-64"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              {sortedVersions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <div className="relative w-16 h-16 mb-4">
                    <FileText className="w-16 h-16 text-gray-200" />
                    <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-red-100 flex items-center justify-center">
                      <X className="w-3.5 h-3.5 text-red-400" />
                    </div>
                  </div>
                  <p className="text-sm font-medium text-gray-700">
                    No documents uploaded yet
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    Upload a BOM and Drawing to create a version
                  </p>
                </div>
              ) : (
                <>
                  <table className="min-w-full">
                    <thead>
                      <tr className="bg-indigo-50/70 border-b border-indigo-100">
                        <th className="px-4 py-3 text-left text-xs font-semibold text-indigo-600 uppercase tracking-wider w-8">
                          #
                        </th>
                        <SortTh label="Version" sortKey="version" />
                        <SortTh label="Uploaded on" sortKey="uploaded_at" />
                        <SortTh label="Your Remarks" sortKey="vendor_remarks" />
                        <SortTh
                          label="Agency Remarks"
                          sortKey="agency_remarks"
                        />
                        <th className="px-4 py-3 text-left text-xs font-semibold text-indigo-600 uppercase tracking-wider whitespace-nowrap">
                          Checklist
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-indigo-600 uppercase tracking-wider whitespace-nowrap">
                          Documents
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-indigo-600 uppercase tracking-wider whitespace-nowrap">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {paginatedVersions.map((version, rowIdx) => {
                        const versionDocs = groupedDocs[version];
                        const bomDoc = versionDocs?.["BOM"];
                        const drawingDoc = versionDocs?.["Drawing"];
                        const isExpanded = expandedVersions.has(version);
                        const vendorRemarks =
                          bomDoc?.vendor_remarks ||
                          drawingDoc?.vendor_remarks ||
                          "";
                        const agencyRemarks =
                          bomDoc?.agency_remarks ||
                          drawingDoc?.agency_remarks ||
                          "";
                        const uploadedAt =
                          bomDoc?.uploaded_at || drawingDoc?.uploaded_at;
                        const rowNum =
                          (currentPage - 1) * ROWS_PER_PAGE + rowIdx + 1;
                        const drawingUrl = drawingDoc
                          ? toFileUrl(drawingDoc.file_path)
                          : "";
                        const bomUrl = bomDoc ? toFileUrl(bomDoc.file_path) : "";
                        const versionMessages = messages.filter(
                          (m) => m.version === parseInt(version)
                        );
                        const clStatus =
                          versionChecklistStatus[version] ?? "none";

                        return (
                          <React.Fragment key={version}>
                            <tr
                              className="hover:bg-gray-50/60 cursor-pointer transition-colors"
                              onClick={() => toggleVersion(version)}
                            >
                              <td className="px-4 py-3.5 text-sm text-gray-500">
                                {rowNum}
                              </td>
                              <td className="px-4 py-3.5 text-sm">
                                <span className="inline-flex items-center gap-1.5 font-medium text-gray-800">
                                  {isExpanded ? (
                                    <ChevronDown className="w-4 h-4 text-indigo-400" />
                                  ) : (
                                    <ChevronRight className="w-4 h-4 text-gray-400" />
                                  )}
                                  Version {version}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-sm text-gray-600 whitespace-nowrap">
                                {formatDateTime(uploadedAt)}
                              </td>
                              <td className="px-4 py-3.5 text-sm text-gray-600 max-w-[120px]">
                                <span
                                  className="truncate block"
                                  title={vendorRemarks}
                                >
                                  {vendorRemarks
                                    ? vendorRemarks.slice(0, 30) +
                                      (vendorRemarks.length > 30 ? "..." : "")
                                    : "—"}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-sm text-gray-600 max-w-[120px]">
                                <span
                                  className="truncate block"
                                  title={agencyRemarks}
                                >
                                  {agencyRemarks
                                    ? agencyRemarks.slice(0, 30) +
                                      (agencyRemarks.length > 30 ? "..." : "")
                                    : "—"}
                                </span>
                              </td>
                              <td
                                className="px-4 py-3.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <ChecklistStatusPill status={clStatus} />
                              </td>
                              <td className="px-4 py-3.5 text-sm">
                                <div className="flex items-center gap-3">
                                  {drawingDoc && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setOpenPreview(drawingUrl);
                                      }}
                                      className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-medium text-xs"
                                    >
                                      <Eye className="w-3.5 h-3.5" /> Drawing
                                    </button>
                                  )}
                                  {bomDoc && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setOpenPreview(bomUrl);
                                      }}
                                      className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-medium text-xs"
                                    >
                                      <Eye className="w-3.5 h-3.5" /> BOM
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-3.5">
                                <div
                                  className="flex items-center gap-2"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    onClick={() =>
                                      handleViewChecklist(parseInt(version))
                                    }
                                    className="text-indigo-600 hover:text-indigo-800 text-xs font-semibold hover:underline"
                                  >
                                    Checklist
                                  </button>
                                  <span className="text-gray-300">|</span>
                                  <button
                                    onClick={() =>
                                      handleOpenConversations(parseInt(version))
                                    }
                                    className="relative text-indigo-600 hover:text-indigo-800 text-xs font-semibold hover:underline inline-flex items-center gap-1"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    Chat
                                    {versionMessages.length > 0 && (
                                      <span className="ml-0.5 text-[9px] bg-indigo-600 text-white w-3.5 h-3.5 flex items-center justify-center rounded-full font-bold">
                                        {versionMessages.length}
                                      </span>
                                    )}
                                  </button>
                                </div>
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr>
                                <td
                                  colSpan={8}
                                  className="bg-gray-50/60 px-6 py-5 border-t border-gray-100"
                                >
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                      <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-widest mb-3">
                                        Remarks
                                      </h4>
                                      <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-4">
                                        <div className="flex items-center gap-2 text-xs text-gray-400 border-b border-gray-100 pb-3">
                                          <Calendar className="w-3.5 h-3.5" />
                                          <span>
                                            {formatDateTime(uploadedAt)}
                                          </span>
                                          <span className="mx-1 text-gray-200">
                                            |
                                          </span>
                                          <User className="w-3.5 h-3.5" />
                                          <span className="font-medium text-gray-600">
                                            {purchaseOrder.vendor_name || "—"}
                                          </span>
                                        </div>
                                        <div>
                                          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">
                                            Vendor Remarks
                                          </p>
                                          {editingRemarksVersion === version ? (
                                            <div className="flex gap-2 items-center">
                                              <input
                                                type="text"
                                                value={newVendorRemarks}
                                                onChange={(e) =>
                                                  setNewVendorRemarks(
                                                    e.target.value
                                                  )
                                                }
                                                className="flex-1 px-2 py-1 border border-gray-300 rounded text-sm"
                                                autoFocus
                                              />
                                              <button
                                                onClick={() =>
                                                  handleSaveRemarks(version)
                                                }
                                                className="text-green-600 hover:text-green-800 text-xs font-semibold"
                                              >
                                                Save
                                              </button>
                                              <button
                                                onClick={() => {
                                                  setEditingRemarksVersion(
                                                    null
                                                  );
                                                  setNewVendorRemarks("");
                                                }}
                                                className="text-gray-500 hover:text-gray-700 text-xs font-medium"
                                              >
                                                Cancel
                                              </button>
                                            </div>
                                          ) : (
                                            <p
                                              className="text-sm text-gray-800 cursor-pointer hover:text-indigo-600 flex items-center gap-1 group"
                                              onClick={() => {
                                                setEditingRemarksVersion(
                                                  version
                                                );
                                                setNewVendorRemarks(
                                                  vendorRemarks || ""
                                                );
                                              }}
                                              title="Click to edit"
                                            >
                                              {vendorRemarks ||
                                                "No vendor remarks provided."}
                                              <span className="text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity text-xs">
                                                ✎
                                              </span>
                                            </p>
                                          )}
                                        </div>
                                        <div>
                                          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">
                                            Agency Remarks
                                          </p>
                                          <p className="text-sm text-gray-800">
                                            {agencyRemarks ||
                                              "No agency remarks provided."}
                                          </p>
                                        </div>
                                      </div>
                                    </div>

                                    <div>
                                      <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-widest mb-3">
                                        Documents
                                      </h4>
                                      <div className="space-y-2.5">
                                        {drawingDoc &&
                                          (() => {
                                            const ic = getFileIcon(
                                              drawingDoc.file_name || "drawing.pdf"
                                            );
                                            return (
                                              <div className="flex items-center justify-between bg-white border border-gray-200 rounded-xl px-4 py-3 shadow-sm">
                                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                                  <div
                                                    className={`w-9 h-9 flex-shrink-0 ${ic.bg} rounded-lg flex items-center justify-center`}
                                                  >
                                                    <span
                                                      className={`text-[10px] font-bold ${ic.text}`}
                                                    >
                                                      {ic.label}
                                                    </span>
                                                  </div>
                                                  <div className="min-w-0 flex-1">
                                                    <p className="text-sm font-medium text-gray-900 truncate max-w-[200px]">
                                                      {drawingDoc.file_name}
                                                    </p>
                                                    <p className="text-[10px] text-gray-400">
                                                      {formatDateTime(
                                                        drawingDoc.uploaded_at
                                                      )}
                                                    </p>
                                                  </div>
                                                </div>
                                                <div className="flex items-center gap-3 flex-shrink-0">
                                                  <button
                                                    onClick={() =>
                                                      setOpenPreview(drawingUrl)
                                                    }
                                                    className="text-indigo-600 hover:text-indigo-800 text-xs font-medium flex items-center gap-1"
                                                  >
                                                    <Eye className="w-3.5 h-3.5" />{" "}
                                                    View
                                                  </button>
                                                  <span className="text-gray-200">
                                                    |
                                                  </span>
                                                  <a
                                                    href={drawingUrl}
                                                    download={
                                                      drawingDoc.file_name
                                                    }
                                                    onClick={(e) =>
                                                      e.stopPropagation()
                                                    }
                                                    className="text-indigo-600 hover:text-indigo-800 text-xs font-medium flex items-center gap-1"
                                                  >
                                                    <Download className="w-3.5 h-3.5" />{" "}
                                                    Download
                                                  </a>
                                                </div>
                                              </div>
                                            );
                                          })()}

                                        {bomDoc &&
                                          (() => {
                                            const ic = getFileIcon(
                                              bomDoc.file_name || "bom.xlsx"
                                            );
                                            return (
                                              <div className="flex items-center justify-between bg-white border border-gray-200 rounded-xl px-4 py-3 shadow-sm">
                                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                                  <div
                                                    className={`w-9 h-9 flex-shrink-0 ${ic.bg} rounded-lg flex items-center justify-center`}
                                                  >
                                                    <span
                                                      className={`text-[10px] font-bold ${ic.text}`}
                                                    >
                                                      {ic.label}
                                                    </span>
                                                  </div>
                                                  <div className="min-w-0 flex-1">
                                                    <p className="text-sm font-medium text-gray-900 truncate max-w-[200px]">
                                                      {bomDoc.file_name}
                                                    </p>
                                                    <p className="text-[10px] text-gray-400">
                                                      {formatDateTime(
                                                        bomDoc.uploaded_at
                                                      )}
                                                    </p>
                                                  </div>
                                                </div>
                                                <div className="flex items-center gap-3 flex-shrink-0">
                                                  <button
                                                    onClick={() =>
                                                      setOpenPreview(bomUrl)
                                                    }
                                                    className="text-indigo-600 hover:text-indigo-800 text-xs font-medium flex items-center gap-1"
                                                  >
                                                    <Eye className="w-3.5 h-3.5" />{" "}
                                                    View
                                                  </button>
                                                  <span className="text-gray-200">
                                                    |
                                                  </span>
                                                  <a
                                                    href={bomUrl}
                                                    download={bomDoc.file_name}
                                                    onClick={(e) =>
                                                      e.stopPropagation()
                                                    }
                                                    className="text-indigo-600 hover:text-indigo-800 text-xs font-medium flex items-center gap-1"
                                                  >
                                                    <Download className="w-3.5 h-3.5" />{" "}
                                                    Download
                                                  </a>
                                                </div>
                                              </div>
                                            );
                                          })()}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>

                  {/* Pagination */}
                  <div className="px-6 py-4 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <p className="text-xs text-gray-500">
                      Showing{" "}
                      {Math.min(
                        (currentPage - 1) * ROWS_PER_PAGE + 1,
                        sortedVersions.length
                      )}
                      –
                      {Math.min(
                        currentPage * ROWS_PER_PAGE,
                        sortedVersions.length
                      )}{" "}
                      of {sortedVersions.length} version
                      {sortedVersions.length !== 1 ? "s" : ""}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          setCurrentPage((p) => Math.max(1, p - 1))
                        }
                        disabled={currentPage === 1}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      {Array.from(
                        { length: Math.min(totalPages, 5) },
                        (_, i) => {
                          const page = i + 1;
                          return (
                            <button
                              key={page}
                              onClick={() => setCurrentPage(page)}
                              className={`w-8 h-8 flex items-center justify-center rounded-lg text-sm font-medium transition-colors ${
                                currentPage === page
                                  ? "bg-indigo-600 text-white shadow-sm"
                                  : "border border-gray-200 text-gray-600 hover:bg-gray-50"
                              }`}
                            >
                              {page}
                            </button>
                          );
                        }
                      )}
                      {totalPages > 5 && (
                        <span className="text-gray-400 text-sm">...</span>
                      )}
                      <button
                        onClick={() =>
                          setCurrentPage((p) => Math.min(totalPages, p + 1))
                        }
                        disabled={currentPage >= totalPages}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="lg:col-span-1">

          {/* ════════════ HISTORY PANEL ═════════════════════════════════ */}
          {rightPanelMode === "history" && (
            <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm sticky top-4">
              <h3 className="text-sm font-semibold text-gray-900 uppercase tracking-wide mb-5 flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-400" />
                History Tracker
              </h3>
              <div className="flow-root">
                <ul className="-mb-8">
                  {history.length === 0 ? (
                    <li className="text-gray-400 text-sm text-center py-8">
                      No history available.
                    </li>
                  ) : (
                    history.map((event: any, eventIdx: number) => {
                      const isLatest = eventIdx === 0;
                      const isSubmitted = event.to_status === "Submitted";
                      const isApproved = event.to_status === "Approved";
                      const isReturned =
                        event.to_status === "Returned for Correction";
                      return (
                        <li key={event.id}>
                          <div className="relative pb-7">
                            {eventIdx !== history.length - 1 && (
                              <span className="absolute top-5 left-[15px] -ml-px h-full w-0.5 bg-gray-100" />
                            )}
                            <div className="relative flex space-x-3">
                              <div className="flex-shrink-0">
                                <span
                                  className={`w-7 h-7 rounded-full flex items-center justify-center ring-4 ring-white ${
                                    isApproved
                                      ? "bg-green-100"
                                      : isReturned
                                      ? "bg-red-100"
                                      : isSubmitted
                                      ? "bg-indigo-100"
                                      : "bg-gray-100"
                                  }`}
                                >
                                  {isApproved ? (
                                    <CheckCircle className="w-3.5 h-3.5 text-green-500" />
                                  ) : isReturned ? (
                                    <AlertCircle className="w-3.5 h-3.5 text-red-400" />
                                  ) : isSubmitted ? (
                                    <CheckCircle
                                      className={`w-3.5 h-3.5 ${
                                        isLatest
                                          ? "text-indigo-600"
                                          : "text-indigo-400"
                                      }`}
                                    />
                                  ) : (
                                    <div className="w-2 h-2 bg-gray-400 rounded-full" />
                                  )}
                                </span>
                              </div>
                              <div className="min-w-0 flex-1 pt-1">
                                <p
                                  className={`text-sm font-semibold ${
                                    isApproved
                                      ? "text-green-700"
                                      : isReturned
                                      ? "text-red-600"
                                      : isLatest && isSubmitted
                                      ? "text-indigo-700"
                                      : "text-gray-700"
                                  }`}
                                >
                                  {event.action}
                                </p>
                                {event.remarks && (
                                  <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                                    {event.remarks.length > 80
                                      ? event.remarks.slice(0, 80) + "..."
                                      : event.remarks}
                                  </p>
                                )}
                                <div className="flex items-center gap-2 mt-1">
                                  <p className="text-[11px] text-gray-400">
                                    {formatDateTime(event.created_at)}
                                  </p>
                                  {isLatest && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-indigo-50 text-indigo-600 border border-indigo-100">
                                      Latest
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })
                  )}
                </ul>
              </div>
            </div>
          )}

          {/* ════════════ CHECKLIST PANEL (ENHANCED) ═════════════════════ */}
          {rightPanelMode === "checklist" && (
            <div
              className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden sticky top-4 flex flex-col"
              style={{ maxHeight: "calc(100vh - 100px)" }}
            >
              {/* Panel header */}
              <div className="px-4 pt-4 pb-3 border-b border-gray-100 flex-shrink-0">
                <div className="flex items-center justify-between mb-3">
                  <button
                    onClick={handleCloseRightPanel}
                    className="flex items-center gap-1 text-xs text-gray-500 hover:text-indigo-600 transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> History
                  </button>
                  <div className="flex items-center gap-1.5">
                    {/* Refresh button */}
                    <button
                      onClick={handleRefreshChecklist}
                      disabled={loadingChecklist}
                      className="p-1.5 rounded-lg border border-gray-200 text-gray-400 hover:text-indigo-600 hover:border-indigo-300 transition-colors disabled:opacity-40"
                      title="Refresh checklist"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${
                          loadingChecklist ? "animate-spin" : ""
                        }`}
                      />
                    </button>
                    {/* BOM / Drawing toggle */}
                    <div className="flex bg-gray-100 rounded-lg p-0.5">
                      {(["Drawing", "BOM"] as const).map((t) => (
                        <button
                          key={t}
                          onClick={() => setChecklistDocType(t)}
                          className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                            checklistDocType === t
                              ? "bg-white text-indigo-700 shadow-sm"
                              : "text-gray-500"
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Title + version */}
                <div className="mb-3">
                  <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-widest">
                    Agency Checklist
                  </p>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <p className="text-sm font-bold text-gray-800">
                      Version {checklistVersion} — {checklistDocType}
                    </p>
                    {checklistDecisionStatus !== "none" && (
                      <ChecklistStatusPill status={checklistDecisionStatus} />
                    )}
                  </div>
                  {checklistSummaryData && (
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      {checklistSummaryData.po_title}
                    </p>
                  )}
                </div>

                {/* Decision banner */}
                {!loadingChecklist && checklistDecisionStatus === "approved" && (
                  <div className="flex items-start gap-2 bg-green-50 border border-green-200 rounded-lg px-3 py-2 mb-3">
                    <ShieldCheck className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-green-800">
                        Document Approved
                      </p>
                      <p className="text-[11px] text-green-700 mt-0.5">
                        The agency has approved this{" "}
                        {checklistDocType} submission. Review the checklist
                        below to understand what was verified.
                      </p>
                    </div>
                  </div>
                )}
                {!loadingChecklist &&
                  checklistDecisionStatus === "returned" && (
                    <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">
                      <ShieldAlert className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-bold text-red-800">
                          Returned for Correction
                        </p>
                        <p className="text-[11px] text-red-700 mt-0.5">
                          Items marked <strong>NO</strong> require attention
                          before resubmission. Check the agency remarks for
                          details.
                        </p>
                      </div>
                    </div>
                  )}

                {/* Agency remarks for this doc type */}
                {checklistSummaryData?.documents?.[checklistDocType]
                  ?.agency_remarks && (
                  <div className="bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-3">
                    <p className="text-[10px] font-bold text-amber-600 mb-0.5 uppercase tracking-wider">
                      Agency Remarks
                    </p>
                    <p className="text-xs text-amber-800">
                      {
                        checklistSummaryData.documents[checklistDocType]
                          .agency_remarks
                      }
                    </p>
                  </div>
                )}

                {loadingChecklist ? (
                  <div className="flex items-center justify-center py-6">
                    <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
                  </div>
                ) : (
                  <>
                    {/* Stats row */}
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <div className="flex flex-col items-center min-w-0">
                        <div className="flex items-center gap-1">
                          <CheckCircle className="w-3 h-3 text-green-500" />
                          <span className="text-base font-bold text-gray-800">
                            {yesCount}
                          </span>
                        </div>
                        <span className="text-[9px] text-gray-400 font-medium">
                          YES
                        </span>
                      </div>
                      <div className="flex flex-col items-center min-w-0">
                        <div className="flex items-center gap-1">
                          <XCircle className="w-3 h-3 text-red-500" />
                          <span className="text-base font-bold text-gray-800">
                            {noCount}
                          </span>
                        </div>
                        <span className="text-[9px] text-gray-400 font-medium">
                          NO
                        </span>
                      </div>
                      <div className="flex flex-col items-center min-w-0">
                        <div className="flex items-center gap-1">
                          <Minus className="w-3 h-3 text-gray-400" />
                          <span className="text-base font-bold text-gray-800">
                            {naCount}
                          </span>
                        </div>
                        <span className="text-[9px] text-gray-400 font-medium">
                          N/A
                        </span>
                      </div>
                      <div className="flex flex-col items-center min-w-0">
                        <div className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-gray-300" />
                          <span className="text-base font-bold text-gray-800">
                            {pendingCount}
                          </span>
                        </div>
                        <span className="text-[9px] text-gray-400 font-medium">
                          PENDING
                        </span>
                      </div>
                      {/* Donut chart */}
                      <div className="flex flex-col items-center">
                        <div className="relative w-11 h-11">
                          <svg
                            viewBox="0 0 48 48"
                            className="-rotate-90 w-11 h-11"
                          >
                            <circle
                              cx="24"
                              cy="24"
                              r={radius}
                              fill="none"
                              stroke="#e5e7eb"
                              strokeWidth="4"
                            />
                            <circle
                              cx="24"
                              cy="24"
                              r={radius}
                              fill="none"
                              stroke={
                                completionPct >= 80
                                  ? "#22c55e"
                                  : completionPct >= 50
                                  ? "#f59e0b"
                                  : "#6366f1"
                              }
                              strokeWidth="4"
                              strokeDasharray={circumference}
                              strokeDashoffset={strokeDash}
                              strokeLinecap="round"
                            />
                          </svg>
                          <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-gray-700">
                            {completionPct}%
                          </span>
                        </div>
                        <span className="text-[9px] text-gray-400 font-medium">
                          DONE
                        </span>
                      </div>
                    </div>

                    {/* Not yet evaluated notice */}
                    {!checklistSummaryData && (
                      <div className="mt-3 p-3 bg-gray-50 border border-gray-100 rounded-lg flex items-start gap-2">
                        <Info className="w-3.5 h-3.5 text-gray-400 flex-shrink-0 mt-0.5" />
                        <p className="text-xs text-gray-400 leading-relaxed">
                          The agency hasn't evaluated this{" "}
                          {checklistDocType} yet. Check back once the agency
                          reviews your submission.
                        </p>
                      </div>
                    )}

                    {/* All-pending notice */}
                    {checklistSummaryData &&
                      answeredCount === 0 &&
                      pendingCount > 0 && (
                        <div className="mt-3 p-3 bg-indigo-50 border border-indigo-100 rounded-lg flex items-start gap-2">
                          <Info className="w-3.5 h-3.5 text-indigo-400 flex-shrink-0 mt-0.5" />
                          <p className="text-xs text-indigo-600 leading-relaxed">
                            The agency is currently evaluating this document.
                            The checklist will update once they complete their
                            review.
                          </p>
                        </div>
                      )}
                  </>
                )}
              </div>

              {/* Filters + search */}
              {!loadingChecklist && checklistSummaryData && (
                <>
                  <div className="px-4 pt-3 pb-2 flex-shrink-0">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                      <input
                        type="text"
                        placeholder="Search checklist items..."
                        value={checklistSearch}
                        onChange={(e) => setChecklistSearch(e.target.value)}
                        className="w-full pl-8 pr-3 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-indigo-500 focus:border-indigo-500 bg-gray-50"
                      />
                    </div>
                  </div>

                  <div className="px-4 pb-3 flex gap-1 flex-wrap flex-shrink-0">
                    {(
                      [
                        { key: "all", label: `All (${totalCount})`, color: "indigo" },
                        { key: "yes", label: `Yes (${yesCount})`, color: "green" },
                        { key: "no", label: `No (${noCount})`, color: "red" },
                        { key: "na", label: `N/A (${naCount})`, color: "gray" },
                        { key: "pending", label: `Pending (${pendingCount})`, color: "amber" },
                      ] as {
                        key: ChecklistFilter;
                        label: string;
                        color: string;
                      }[]
                    ).map((f) => (
                      <button
                        key={f.key}
                        onClick={() => setChecklistFilter(f.key)}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                          checklistFilter === f.key
                            ? f.color === "indigo"
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : f.color === "green"
                              ? "bg-green-100 text-green-700 border-green-300"
                              : f.color === "red"
                              ? "bg-red-100 text-red-700 border-red-300"
                              : f.color === "amber"
                              ? "bg-amber-100 text-amber-700 border-amber-300"
                              : "bg-gray-200 text-gray-700 border-gray-300"
                            : "bg-white text-gray-500 border-gray-200 hover:bg-gray-50"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {/* Category-grouped checklist items */}
                  <div className="flex-1 overflow-y-auto">
                    {Object.keys(groupedFilteredItems).length === 0 ? (
                      <div className="px-4 py-8 text-center">
                        <ClipboardList className="w-8 h-8 text-gray-200 mx-auto mb-2" />
                        <p className="text-xs text-gray-400">
                          No items match the current filter.
                        </p>
                      </div>
                    ) : (
                      Object.entries(groupedFilteredItems).map(
                        ([category, items]) => {
                          const isCatCollapsed =
                            collapsedCategories.has(category);
                          const catYes = items.filter(
                            (i) => normaliseValue(i.value) === "YES"
                          ).length;
                          const catNo = items.filter(
                            (i) => normaliseValue(i.value) === "NO"
                          ).length;

                          return (
                            <div key={category}>
                              <button
                                onClick={() => toggleCategory(category)}
                                className="w-full flex items-center justify-between px-4 py-2 bg-gray-50 border-y border-gray-100 hover:bg-gray-100 transition-colors"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <CollapseIcon
                                    className={`w-3 h-3 text-indigo-400 flex-shrink-0 transition-transform ${
                                      isCatCollapsed ? "-rotate-90" : ""
                                    }`}
                                  />
                                  <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wide truncate">
                                    {category}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
                                  {catYes > 0 && (
                                    <span className="text-[9px] font-bold text-green-600 bg-green-100 px-1.5 py-0.5 rounded-full">
                                      {catYes}✓
                                    </span>
                                  )}
                                  {catNo > 0 && (
                                    <span className="text-[9px] font-bold text-red-600 bg-red-100 px-1.5 py-0.5 rounded-full">
                                      {catNo}✗
                                    </span>
                                  )}
                                  <span className="text-[9px] text-gray-400">
                                    {items.length}
                                  </span>
                                </div>
                              </button>

                              {!isCatCollapsed &&
                                items.map((item) => {
                                  const n = normaliseValue(item.value);
                                  const rowBg =
                                    n === "NO"
                                      ? "bg-red-50/40"
                                      : n === "YES"
                                      ? "bg-green-50/20"
                                      : "";
                                  return (
                                    <div
                                      key={item.idx}
                                      className={`flex items-start gap-2 px-4 py-2.5 border-b border-gray-50 hover:bg-gray-50/60 transition-colors ${rowBg}`}
                                    >
                                      <span className="text-[10px] font-semibold text-gray-400 w-5 flex-shrink-0 mt-0.5 text-right">
                                        {item.idx}
                                      </span>
                                      <div className="flex-1 min-w-0">
                                        <p className="text-[11px] text-gray-700 leading-relaxed">
                                          {item.question}
                                        </p>
                                        {n === "NO" && item.remarks && (
                                          <div className="flex items-start gap-1 mt-1 bg-red-50 border border-red-100 rounded px-2 py-1">
                                            <AlertCircle className="w-2.5 h-2.5 text-red-400 flex-shrink-0 mt-0.5" />
                                            <p className="text-[10px] text-red-600 leading-relaxed">
                                              {item.remarks}
                                            </p>
                                          </div>
                                        )}
                                        {n !== "NO" &&
                                          item.remarks &&
                                          !item.remarks
                                            .toLowerCase()
                                            .startsWith("ai suggests") && (
                                            <p className="text-[10px] text-gray-400 italic mt-0.5 leading-relaxed">
                                              {item.remarks}
                                            </p>
                                          )}
                                      </div>
                                      <div className="flex-shrink-0 mt-0.5">
                                        <ValueBadge val={item.value} />
                                      </div>
                                    </div>
                                  );
                                })}
                            </div>
                          );
                        }
                      )
                    )}
                  </div>

                  <div className="px-4 py-2 border-t border-gray-100 bg-gray-50/50 flex-shrink-0">
                    <p className="text-[10px] text-gray-400 text-center">
                      Agency Checklist · Version {checklistVersion} ·{" "}
                      {checklistDocType}
                    </p>
                  </div>
                </>
              )}

              {/* Empty state when no data and not loading */}
              {!loadingChecklist && !checklistSummaryData && (
                <div className="flex-1 flex flex-col items-center justify-center px-4 py-10 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center mb-4">
                    <ClipboardList className="w-7 h-7 text-gray-300" />
                  </div>
                  <p className="text-sm font-semibold text-gray-600 mb-1">
                    Checklist not yet available
                  </p>
                  <p className="text-xs text-gray-400 leading-relaxed max-w-[200px]">
                    The agency will fill this checklist during their review of
                    Version {checklistVersion}.
                  </p>
                  <button
                    onClick={handleRefreshChecklist}
                    className="mt-4 flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-600 border border-indigo-200 rounded-lg hover:bg-indigo-50 transition-colors"
                  >
                    <RefreshCw className="w-3 h-3" /> Refresh
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ════════════ CONVERSATIONS PANEL ═══════════════════════════ */}
          {rightPanelMode === "conversations" && (
            <div
              className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden sticky top-4 flex flex-col"
              style={{ height: "calc(100vh - 160px)", minHeight: 500 }}
            >
              {/* Header */}
              <div className="px-4 pt-4 pb-3 border-b border-gray-100 flex-shrink-0">
                <div className="flex items-center justify-between mb-2">
                  <button
                    onClick={handleCloseRightPanel}
                    className="flex items-center gap-1 text-xs text-gray-500 hover:text-indigo-600"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> History
                  </button>
                  <select
                    value={conversationVersion ?? ""}
                    onChange={(e) =>
                      setConversationVersion(
                        e.target.value ? Number(e.target.value) : null
                      )
                    }
                    className="text-xs border border-gray-200 rounded-lg px-2 py-1 focus:ring-indigo-400 focus:border-indigo-400 outline-none bg-white text-gray-700"
                  >
                    <option value="">All versions</option>
                    {(
                      [
                        ...new Set(documents.map((d: any) => d.version)),
                      ] as number[]
                    )
                      .sort()
                      .map((v) => (
                        <option key={v} value={v}>
                          Version {v}
                        </option>
                      ))}
                  </select>
                </div>
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-indigo-400" />
                  Conversations
                </h3>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Messages from the vetting agency — visible to both sides
                </p>
              </div>

              {/* Messages area */}
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
                {loadingMessages ? (
                  <div className="flex items-center justify-center h-full">
                    <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
                  </div>
                ) : conversationTimeline.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full gap-3 text-gray-300">
                    <MessageSquare className="w-10 h-10" />
                    <p className="text-sm text-gray-400 text-center">
                      No messages yet
                    </p>
                    <p className="text-xs text-gray-300 text-center">
                      The agency will send messages here once they review your
                      documents.
                    </p>
                  </div>
                ) : (
                  conversationTimeline.map((item) => {
                    if (item.type === "version_divider") {
                      return (
                        <VersionDivider
                          key={item.id}
                          version={item.version}
                        />
                      );
                    }
                    if (
                      conversationVersion != null &&
                      item.version != null &&
                      item.version !== conversationVersion
                    ) {
                      return null;
                    }
                    const isAgency = item.sender_role === "VettingAgency";
                    return (
                      <div
                        key={item.id}
                        className={`flex ${
                          isAgency ? "justify-start" : "justify-end"
                        } gap-2`}
                      >
                        {isAgency && (
                          <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center flex-shrink-0 mt-1">
                            <span className="text-[9px] font-bold text-indigo-600">
                              {item.sender_name?.[0] || "A"}
                            </span>
                          </div>
                        )}
                        <div
                          className={`flex flex-col ${
                            isAgency ? "items-start" : "items-end"
                          } max-w-[85%]`}
                        >
                          <div
                            className={`rounded-2xl px-3 py-2 ${
                              isAgency
                                ? "bg-indigo-50 border border-indigo-100 rounded-tl-sm"
                                : "bg-gray-100 border border-gray-200 rounded-tr-sm"
                            }`}
                          >
                            <div className="flex items-center gap-1.5 mb-0.5">
                              <span className="text-[10px] font-bold text-gray-600">
                                {item.sender_name}
                              </span>
                              {item.version && (
                                <span className="text-[9px] bg-indigo-100 text-indigo-600 px-1.5 py-0.5 rounded-full font-semibold">
                                  v{item.version}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-800 leading-relaxed">
                              {item.content}
                            </p>
                            <p className="text-[9px] text-gray-400 mt-1">
                              {formatDateTime(item.created_at)}
                            </p>
                          </div>
                        </div>
                        {!isAgency && (
                          <div className="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0 mt-1">
                            <span className="text-[9px] font-bold text-gray-500">
                              {item.sender_name?.[0] || "V"}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message input */}
              <div className="border-t border-gray-200 px-3 py-3 bg-gray-50 flex-shrink-0">
                <div className="flex gap-2 items-end">
                  <textarea
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder="Reply to agency…"
                    rows={2}
                    className="flex-1 px-3 py-2 text-xs border border-gray-300 rounded-xl resize-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 outline-none bg-white"
                  />
                  <button
                    onClick={handleSendMessage}
                    disabled={sendingMessage || !newMessage.trim()}
                    className="p-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm flex-shrink-0"
                  >
                    {sendingMessage ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                {conversationVersion && (
                  <p className="text-[10px] text-gray-400 mt-1.5 text-center">
                    Replying in context of Version {conversationVersion}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Floating Submit Button */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end space-y-2 pointer-events-none">
        <div className="pointer-events-auto">
          <button
            onClick={handleSubmitToAgency}
            disabled={!canSubmit}
            className="flex items-center justify-center py-3 px-6 rounded-full shadow-xl text-base font-semibold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 hover:scale-105 active:scale-95"
          >
            <Send className="w-5 h-5 mr-2" />
            Submit to Vetting Agency
          </button>
        </div>
        {/* ── CHANGED: hint text now only shown on Returned status ── */}
        {!canSubmit &&
          purchaseOrder.status === "Returned for Correction" && (
            <div className="pointer-events-auto bg-white/90 backdrop-blur-sm px-4 py-1.5 rounded-full shadow-md border border-gray-200 text-xs text-gray-600 font-medium">
              Upload revised documents to enable resubmit.
            </div>
          )}
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(4px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .animate-fadeIn {
          animation: fadeIn 0.25s ease-out forwards;
        }
      `}</style>
    </div>
  );
};