import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../services/api";
import {
  ArrowLeft,
  UploadCloud,
  Send,
  Clock,
  FileText,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Eye,
  X,
  File,
  Calendar,
  User,
  Paperclip,
  Download,
  CheckCircle,
} from "lucide-react";
import { StatusBadge } from "../components/StatusBadge";
import { formatDateTime } from "../utils/date";
import { PreviewDialog } from "../components/PreviewDialog";

export const VendorPurchaseOrderDetails = () => {
  const { id: paramId } = useParams();
  const navigate = useNavigate();
  const [purchaseOrder, setPurchaseOrder] = useState<any>(null);
  const [loaded, setLoaded] = useState(false);
  const [bomFile, setBomFile] = useState<File | null>(null);
  const [drawingFile, setDrawingFile] = useState<File | null>(null);
  const [remarks, setRemarks] = useState("");
  const [uploading, setUploading] = useState(false);
  const [title, setTitle] = useState("");
  const [expandedVersions, setExpandedVersions] = useState<Set<string>>(new Set(["1"]));
  const [openPreview, setOpenPreview] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const fetchPurchaseOrder = async () => {
    try {
      const res = await api.get(`/purchase-orders/${paramId}`);
      setPurchaseOrder(res.data);
      setTitle(res.data.title);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (paramId) {
      fetchPurchaseOrder();
    } else {
      setPurchaseOrder({ documents: [], history: [], status: "Draft" });
    }
  }, [paramId]);

  useEffect(() => {
    if (purchaseOrder) setLoaded(true);
  }, [purchaseOrder]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bomFile || !drawingFile) {
      alert("Please select both BOM and Drawing files.");
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.append("bom", bomFile);
    formData.append("drawing", drawingFile);
    formData.append("remarks", remarks);

    try {
      if (!paramId) {
        const { data } = await api.post("/purchase-orders", {
          title,
          description: "",
        });
        await api.post(`/documents/purchase-order/${data.id}`, formData);
        navigate(`/vendor/purchase-order/${data.id}`);
      } else {
        await api.post(`/documents/purchase-order/${paramId}`, formData);
      }
      setBomFile(null);
      setDrawingFile(null);
      setRemarks("");
      fetchPurchaseOrder();
    } catch (err) {
      console.error(err);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitToAgency = async () => {
    try {
      await api.post(`/purchase-orders/${paramId}/submit`);
      fetchPurchaseOrder();
    } catch (err: any) {
      console.error(err);
      const msg = err?.response?.data?.error || "Failed to submit";
      alert(msg);
    }
  };

  const toggleExpandAll = () => {
    const allVersions = Object.keys(groupedDocs);
    if (expandedVersions.size === allVersions.length) {
      setExpandedVersions(new Set());
    } else {
      setExpandedVersions(new Set(allVersions));
    }
  };

  const toggleVersion = (version: string) => {
    const newSet = new Set(expandedVersions);
    if (newSet.has(version)) {
      newSet.delete(version);
    } else {
      newSet.add(version);
    }
    setExpandedVersions(newSet);
  };

  if (!purchaseOrder) return <div className="p-8 text-center">Loading...</div>;

  const canUpload =
    purchaseOrder.status === "Draft" ||
    purchaseOrder.status === "Returned for Correction";
  const lastVersion = Math.max(
    ...purchaseOrder.documents.map((d: any) => d.version),
    0,
  );
  const lastVersionDocs = purchaseOrder.documents.filter(
    (d: any) => d.version === lastVersion,
  );
  const canSubmit =
    (purchaseOrder.status === "Draft" ||
      purchaseOrder.status === "Returned for Correction") &&
    lastVersionDocs.length === 2 &&
    lastVersion > (purchaseOrder.required_version || 0);

  // Group documents by version
  const groupedDocs = purchaseOrder.documents.reduce((acc: any, doc: any) => {
    if (!acc[doc.version]) acc[doc.version] = {};
    acc[doc.version][doc.doc_type] = doc;
    return acc;
  }, {});

  const filteredVersions = Object.keys(groupedDocs)
    .sort((a, b) => parseInt(b) - parseInt(a))
    .filter((v) => {
      if (!searchQuery) return true;
      const docs = groupedDocs[v];
      const bom = docs["BOM"];
      const drawing = docs["Drawing"];
      return (
        (bom?.vendor_remarks || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
        (bom?.agency_remarks || "").toLowerCase().includes(searchQuery.toLowerCase())
      );
    });

  const isAllExpanded = Object.keys(groupedDocs).length > 0 && expandedVersions.size === Object.keys(groupedDocs).length;

  return (
    <div
      className="space-y-6 max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 transition-opacity duration-500"
      style={{ opacity: loaded ? 1 : 0 }}
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => navigate("/vendor")}
            className="text-gray-500 hover:text-gray-900"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">View PO</h2>
            <p className="text-sm text-gray-500">
              Create your purchase order by uploading BOM and drawing files, then submit it for vetting.
            </p>
          </div>
        </div>
        <div className="flex items-center space-x-3">
          <StatusBadge status={purchaseOrder.status} size="lg" />
          {purchaseOrder.status === "Submitted" && (
            <div className="flex items-center text-green-600 bg-green-50 px-3 py-1 rounded-full text-sm">
              <CheckCircle className="w-4 h-4 mr-1" />
              Submitted to vetting agency
            </div>
          )}
        </div>
      </div>

      <PreviewDialog
        fileUrl={openPreview}
        onClose={() => setOpenPreview(null)}
      />

      {/* Main Grid with bottom padding to account for floating button */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 pb-24">
        {/* LEFT COLUMN - Main Content (span 3) */}
        <div className="lg:col-span-3 space-y-6">
          {/* Purchase Order Title */}
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Purchase order title
            </label>
            <input
              type="text"
              required
              disabled={purchaseOrder.status !== "Draft"}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
              placeholder="e.g., Test PO"
            />
          </div>

          {/* Upload Documents Section */}
          {canUpload && (
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <h3 className="text-sm font-medium text-gray-900 mb-4">
                UPLOAD DOCUMENTS (BOM + DRAWING)
              </h3>
              <form onSubmit={handleUpload} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* BOM File Dropzone */}
                  <div className="relative border-2 border-dashed border-gray-300 rounded-lg p-4 hover:bg-gray-50 transition-colors min-h-[100px]">
                    <input
                      type="file"
                      onChange={(e) => setBomFile(e.target.files?.[0] || null)}
                      className="hidden"
                      id="bom-upload"
                      accept=".pdf,image/*"
                    />
                    <label
                      htmlFor="bom-upload"
                      className="cursor-pointer flex flex-col items-center justify-center h-full"
                    >
                      {bomFile ? (
                        <div className="w-full flex items-center bg-gray-100 rounded p-2 relative">
                          <FileText className="w-6 h-6 text-red-500 mr-2" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">
                              {bomFile.name}
                            </p>
                            <p className="text-xs text-gray-500">
                              {(bomFile.size / 1024).toFixed(1)} KB
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setBomFile(null);
                            }}
                            className="p-1 hover:bg-gray-200 rounded-full"
                          >
                            <X className="w-4 h-4 text-gray-500" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center">
                          <UploadCloud className="w-8 h-8 text-indigo-500 mb-2" />
                          <span className="text-sm font-medium text-gray-700">
                            BOM File
                          </span>
                          <span className="text-xs text-gray-500 mt-1">
                            PDF, PNG, JPG up to 10MB
                          </span>
                        </div>
                      )}
                    </label>
                  </div>

                  {/* Drawing File Dropzone */}
                  <div className="relative border-2 border-dashed border-gray-300 rounded-lg p-4 hover:bg-gray-50 transition-colors min-h-[100px]">
                    <input
                      type="file"
                      onChange={(e) =>
                        setDrawingFile(e.target.files?.[0] || null)
                      }
                      className="hidden"
                      id="drawing-upload"
                      accept=".pdf,image/*"
                    />
                    <label
                      htmlFor="drawing-upload"
                      className="cursor-pointer flex flex-col items-center justify-center h-full"
                    >
                      {drawingFile ? (
                        <div className="w-full flex items-center bg-gray-100 rounded p-2 relative">
                          <FileText className="w-6 h-6 text-blue-500 mr-2" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">
                              {drawingFile.name}
                            </p>
                            <p className="text-xs text-gray-500">
                              {(drawingFile.size / 1024).toFixed(1)} KB
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setDrawingFile(null);
                            }}
                            className="p-1 hover:bg-gray-200 rounded-full"
                          >
                            <X className="w-4 h-4 text-gray-500" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center">
                          <UploadCloud className="w-8 h-8 text-indigo-500 mb-2" />
                          <span className="text-sm font-medium text-gray-700">
                            Drawing File
                          </span>
                          <span className="text-xs text-gray-500 mt-1">
                            PDF, PNG, JPG up to 10MB
                          </span>
                        </div>
                      )}
                    </label>
                  </div>
                </div>

                {/* Remarks */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Remarks (optional)
                  </label>
                  <textarea
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    rows={2}
                    placeholder="The document uploaded was related to machines."
                  />
                </div>

                <button
                  type="submit"
                  disabled={!bomFile || !drawingFile || uploading}
                  className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                >
                  {uploading ? "Uploading..." : "Upload Documents"}
                </button>
              </form>
            </div>
          )}

          {/* Document Versions */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <h3 className="text-lg font-medium text-gray-900">
                Document Versions
              </h3>
              <div className="flex items-center space-x-3">
                <button
                  onClick={toggleExpandAll}
                  className="px-3 py-1.5 border border-indigo-300 text-indigo-600 rounded-md text-sm hover:bg-indigo-50"
                >
                  {isAllExpanded ? "Collapse All" : "Expand All"}
                </button>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Search version, remarks..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 pr-3 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-indigo-500 focus:border-indigo-500 w-48"
                  />
                  <div className="absolute left-2.5 top-2 text-gray-400">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-indigo-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-indigo-500 uppercase tracking-wider">
                      Version
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-indigo-500 uppercase tracking-wider">
                      Uploaded on
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-indigo-500 uppercase tracking-wider">
                      Your Remarks
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-indigo-500 uppercase tracking-wider">
                      Agency Remarks
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-indigo-500 uppercase tracking-wider">
                      Document
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-medium text-indigo-500 uppercase tracking-wider">
                      Track
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredVersions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-gray-500">
                        No document versions found.
                      </td>
                    </tr>
                  ) : (
                    filteredVersions.map((version) => {
  const versionDocs = groupedDocs[version];
  const bomDoc = versionDocs["BOM"];
  const drawingDoc = versionDocs["Drawing"];
  const isExpanded = expandedVersions.has(version);

  // Combine remarks from both documents
  const vendorRemarks = bomDoc?.vendor_remarks || drawingDoc?.vendor_remarks || "-";
  const agencyRemarks = bomDoc?.agency_remarks || drawingDoc?.agency_remarks || "-";

  return (
    <React.Fragment key={version}>
      <tr className="hover:bg-gray-50 cursor-pointer" onClick={() => toggleVersion(version)}>
        <td className="px-6 py-4 text-sm">
          <div className="flex items-center">
            <span className="font-medium text-gray-900">Version {version}</span>
            {isExpanded ? (
              <ChevronUp className="w-4 h-4 ml-2 text-gray-400" />
            ) : (
              <ChevronDown className="w-4 h-4 ml-2 text-gray-400" />
            )}
          </div>
        </td>
        <td className="px-6 py-4 text-sm text-gray-500">
          {formatDateTime(bomDoc?.uploaded_at || drawingDoc?.uploaded_at)}
        </td>
        {/* Your Remarks - Check both docs */}
        <td className="px-6 py-4 text-sm text-gray-700 max-w-[150px] truncate">
          {vendorRemarks}
        </td>
        {/* Agency Remarks - Check both docs */}
        <td className="px-6 py-4 text-sm text-gray-700 max-w-[150px] truncate">
          {agencyRemarks}
        </td>
        <td className="px-6 py-4 text-sm">
          <div className="flex items-center space-x-3">
            {bomDoc && (
              <span className="inline-flex items-center text-xs text-gray-500">
                <FileText className="w-3 h-3 text-indigo-500 mr-1" />
                Drawing
              </span>
            )}
            {drawingDoc && (
              <span className="inline-flex items-center text-xs text-gray-500">
                <FileText className="w-3 h-3 text-green-500 mr-1" />
                BOM
              </span>
            )}
          </div>
        </td>
        <td className="px-6 py-4 text-center">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setOpenPreview("/sample.pdf");
            }}
            className="text-indigo-600 hover:text-indigo-900 text-sm font-medium"
          >
            View Checklist
          </button>
        </td>
      </tr>

      {/* Expanded row */}
      {isExpanded && (
        <tr>
          <td colSpan={6} className="px-6 py-4 bg-gray-50 border-t border-gray-100">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Remarks Section */}
              <div>
                <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                  Remarks
                </h4>
                <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
                  <div>
                    <div className="flex items-center text-xs text-gray-500 mb-1">
                      <User className="w-3 h-3 mr-1" />
                      Vendor Remarks
                    </div>
                    <p className="text-sm text-gray-800">
                      {vendorRemarks !== "-" ? vendorRemarks : "No vendor remarks provided."}
                    </p>
                  </div>
                  <div>
                    <div className="flex items-center text-xs text-gray-500 mb-1">
                      <AlertCircle className="w-3 h-3 mr-1" />
                      Agency Remarks
                    </div>
                    <p className="text-sm text-gray-800">
                      {agencyRemarks !== "-" ? agencyRemarks : "No agency remarks provided."}
                    </p>
                  </div>
                </div>
              </div>

              {/* Documents Section (unchanged) */}
              <div>
                <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                  Documents
                </h4>
                <div className="space-y-2">
                  {bomDoc && (
                    <div className="flex items-center justify-between bg-white border border-gray-200 rounded-lg p-2 pl-4">
                      <div className="flex items-center">
                        <div className="w-8 h-8 bg-indigo-100 rounded flex items-center justify-center mr-3">
                          <FileText className="w-4 h-4 text-indigo-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">Drawing.pdf</p>
                          <p className="text-xs text-gray-500">31 Aug, 2022</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => setOpenPreview(`/${bomDoc.file_path}`)}
                          className="text-indigo-600 hover:text-indigo-800 text-xs flex items-center"
                        >
                          <Eye className="w-3 h-3 mr-1" /> View
                        </button>
                        <button
                          className="text-indigo-600 hover:text-indigo-800 text-xs flex items-center"
                          onClick={() => {
                            const link = document.createElement('a');
                            link.href = `/${bomDoc.file_path}`;
                            link.download = bomDoc.file_path.split('/').pop() || 'file.pdf';
                            link.click();
                          }}
                        >
                          <Download className="w-3 h-3 mr-1" /> Download
                        </button>
                      </div>
                    </div>
                  )}
                  {drawingDoc && (
                    <div className="flex items-center justify-between bg-white border border-gray-200 rounded-lg p-2 pl-4">
                      <div className="flex items-center">
                        <div className="w-8 h-8 bg-green-100 rounded flex items-center justify-center mr-3">
                          <FileText className="w-4 h-4 text-green-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">BOM.xlsx</p>
                          <p className="text-xs text-gray-500">31 Aug, 2022</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => setOpenPreview(`/${drawingDoc.file_path}`)}
                          className="text-indigo-600 hover:text-indigo-800 text-xs flex items-center"
                        >
                          <Eye className="w-3 h-3 mr-1" /> View
                        </button>
                        <button
                          className="text-indigo-600 hover:text-indigo-800 text-xs flex items-center"
                          onClick={() => {
                            const link = document.createElement('a');
                            link.href = `/${drawingDoc.file_path}`;
                            link.download = drawingDoc.file_path.split('/').pop() || 'file.xlsx';
                            link.click();
                          }}
                        >
                          <Download className="w-3 h-3 mr-1" /> Download
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </td>
        </tr>
      )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN - History Tracker (span 1) */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center">
              HISTORY TRACKER
            </h3>
            <div className="flow-root">
              <ul className="-mb-8">
                {purchaseOrder.history.length === 0 ? (
                  <li className="text-gray-500 text-sm">No history available.</li>
                ) : (
                  purchaseOrder.history.map((event: any, eventIdx: number) => {
                    const isLatest = eventIdx === 0;
                    const isSubmitted = event.action === "Submitted" || event.to_status === "Submitted";
                    const isCreated = event.action === "Created" || event.action === "Created purchase order";
                    return (
                      <li key={event.id}>
                        <div className="relative pb-8">
                          {eventIdx !== purchaseOrder.history.length - 1 ? (
                            <span
                              className="absolute top-4 left-4 -ml-px h-full w-0.5 bg-gray-200"
                              aria-hidden="true"
                            />
                          ) : null}
                          <div className="relative flex space-x-3">
                            <div>
                              <span
                                className={`h-8 w-8 rounded-full flex items-center justify-center ring-8 ring-white ${
                                  isSubmitted ? "bg-indigo-100" : "bg-gray-100"
                                }`}
                              >
                                {isSubmitted ? (
                                  <CheckCircle className="w-4 h-4 text-indigo-600" />
                                ) : isCreated ? (
                                  <User className="w-4 h-4 text-gray-500" />
                                ) : (
                                  <div className="w-2 h-2 bg-gray-400 rounded-full" />
                                )}
                              </span>
                            </div>
                            <div className="min-w-0 flex-1 pt-1.5 flex justify-between space-x-4">
                              <div>
                                <p className="text-sm text-gray-900 font-medium">
                                  {event.action || "Unknown action"}
                                </p>
                                {event.user_name && (
                                  <p className="text-xs text-gray-500">
                                    {event.user_name}
                                  </p>
                                )}
                              </div>
                              <div className="text-right text-xs whitespace-nowrap text-gray-500">
                                {formatDateTime(event.created_at)}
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
        </div>
      </div>

      {/* FLOATING SUBMIT BUTTON */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end space-y-2 pointer-events-none">
        <div className="pointer-events-auto">
          <button
            onClick={handleSubmitToAgency}
            disabled={!canSubmit}
            className="flex items-center justify-center py-3 px-6 border border-transparent rounded-full shadow-xl text-base font-semibold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 transform hover:scale-105 active:scale-95"
          >
            <Send className="w-5 h-5 mr-2" />
            Submit to Vetting Agency
          </button>
        </div>
        {!canSubmit &&
          purchaseOrder.status !== "Approved" &&
          purchaseOrder.status !== "Under Review" &&
          purchaseOrder.status !== "Submitted" && (
            <div className="pointer-events-auto bg-white/90 backdrop-blur-sm px-4 py-1.5 rounded-full shadow-md border border-gray-200 text-xs text-gray-600 font-medium">
              Upload both BOM and drawing files.
            </div>
        )}
      </div>
    </div>
  );
};