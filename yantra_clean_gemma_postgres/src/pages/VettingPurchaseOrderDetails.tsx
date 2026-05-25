import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { ArrowLeft, CheckCircle, XCircle, FileText, Cpu, Loader2, Scan } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { OCRResultViewer } from '../components/OCRResultViewer';
import { formatDateTime } from '../utils/date';

// ---------- STATIC CHECKLISTS ----------
interface ChecklistItem {
  id: number;
  name: string;
  required: boolean;
  options: string[];
  status?: string;
  extracted?: string | null;
}

interface ChecklistCategory {
  id: number;
  category: string;
  items: ChecklistItem[];
}

const initialDrawingChecklist: ChecklistCategory[] = [
  {
    id: 1,
    category: "Basic Drawing Requirements",
    items: [
      { id: 101, name: "Submitted drawing is a GA drawing as per BIS-SP46-2003", required: true, options: ['Yes', 'No', 'NA'] }
    ]
  },
  {
    id: 2,
    category: "Title Block Information",
    items: [
      { id: 201, name: "Title/Equipment description matches PO", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 202, name: "Drawing Number is present", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 203, name: "Revision Number with details is present", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 204, name: "Sheet Number is present", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 205, name: "Date is present", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 206, name: "Name of Vendor is present", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 207, name: "Unit for all dimensions is specified", required: true, options: ['Yes', 'No', 'NA'] }
    ]
  },
  {
    id: 3,
    category: "Drawing Completeness",
    items: [
      { id: 301, name: "Title of the drawing is correct", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 302, name: "All sheets of the drawing are numbered correctly", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 303, name: "Drawing is complete and covers main assembly and all sub-assemblies", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 304, name: "All critical parts are depicted and marked", required: true, options: ['Yes', 'No', 'NA'] }
    ]
  },
  {
    id: 4,
    category: "Technical Details Block",
    items: [
      { id: 401, name: "Design data/operating parameters provided", required: true, options: ['Yes', 'No', 'NA'] }
    ]
  },
  {
    id: 5,
    category: "Notes Section Requirements",
    items: [
      // These are not in the backend Drawing questions, so they won't auto-fill.
      { id: 501, name: "Shock requirements specified", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 502, name: "Welding requirements specified", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 503, name: "NDT requirements specified", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 504, name: "Heat treatment requirements specified", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 505, name: "Specific test requirements (functional check, pressure/leak test etc.)", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 506, name: "Painting requirements specified", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 507, name: "Preservation requirements specified", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 508, name: "Surface treatment requirements", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 509, name: "Electrical protection requirements", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 510, name: "EMI/EMC requirements", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 511, name: "Type testing requirements", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 512, name: "Weight & CG details", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 513, name: "Tolerances & surface finish details", required: false, options: ['Yes', 'No', 'NA'] }
    ]
  },
  {
    id: 6,
    category: "Bill of Materials",
    items: [
      { id: 601, name: "Detailed Bill of Material (DBOM) provided", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 602, name: "DBOM specifies assemblies, sub-assemblies and components", required: true, options: ['Yes', 'No', 'NA'] }
    ]
  },
  {
    id: 7,
    category: "Traceability",
    items: [
      { id: 701, name: "Forward and backward traceability maintained", required: true, options: ['Yes', 'No', 'NA'] },
      // Items 702 and 703 are not in Backend Drawings questions, so they won't auto-fill.
      { id: 702, name: "Numbering system follows format: AB-000-000-000-000", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 703, name: "Example format followed: AB-007-000-000-000 (Main GA), AB-001-000-000 (Assembly), AB-001-001-000 (Sub-assembly), AB-001-001-001-001 (Component)", required: true, options: ['Yes', 'No', 'NA'] }
    ]
  }
];

const initialBomChecklist: ChecklistCategory[] = [
  {
    id: 1,
    category: "DBOM Basic Requirements",
    items: [
      { id: 101, name: "DBOM is as per the format provided in the QAD-01 R01", required: true, options: ['Yes', 'No', 'NA'] }
    ]
  },
  {
    id: 2,
    category: "DBOM Header Information",
    items: [
      { id: 201, name: "Main GA drawing No is present", required: true, options: ['Yes', 'No', 'NA'] }
    ]
  },
  {
    id: 3,
    category: "Assemblies and Sub-assemblies Details",
    items: [
      { id: 301, name: "Item column is filled", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 302, name: "Drawing No. column is filled", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 303, name: "Part No. column is filled", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 304, name: "Size (Length/Breath/Height/ID/OD/Thickness/Threading) is specified", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 305, name: "Material with Grade and specification is provided", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 306, name: "Quantity is specified", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 307, name: "Source (In-House/Bought-out/COTS/Imported) is indicated", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 308, name: "Manufacturing process is mentioned", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 309, name: "Critical activities requiring inspection are listed", required: true, options: ['Yes', 'No', 'NA'] },
      // Items from 310-318 are NOT in the backend's BOM questions, so they won't auto-fill from AI.
      // Keep them as is or remove them from this part if you don't need them.
      { id: 310, name: "Requirement of NDT (UT/RT/MPT/DPT)", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 311, name: "Marking of Test Zones and Critical Test Zones for NDT", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 312, name: "Requirement of Surface finish", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 313, name: "Requirement of Eddy current / Hydro / Pneumatic Test etc.", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 314, name: "Requirement of static / dynamic balancing", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 315, name: "Requirement of functional ET / ESS / Type Tests", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 316, name: "All components used during ET are included in DBOM", required: true, options: ['Yes', 'No', 'NA'] },
      { id: 317, name: "Linked mating component", required: false, options: ['Yes', 'No', 'NA'] },
      { id: 318, name: "Weight", required: false, options: ['Yes', 'No', 'NA'] }
    ]
  }
];

// ---------- COMPONENT ----------
export const VettingPurchaseOrderDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [purchaseOrder, setPurchaseOrder] = useState<any>(null);
  const [loaded, setLoaded] = useState(false);
  const [runningOCR, setRunningOCR] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [selectedVersion, setSelectedVersion] = useState<string>('');
  const [selectedType, setSelectedType] = useState<string>('BOM');

  // Local responses for static checklists: map item id -> { value, remarks }
  const [checklistResponses, setChecklistResponses] = useState<{ [key: number]: { value: string; remarks: string } }>({});

  const fetchPurchaseOrder = async () => {
    try {
      const res = await api.get(`/purchase-orders/${id}`);
      setPurchaseOrder(res.data);
      if (res.data.documents.length > 0) {
        const firstDoc = res.data.documents[0];
        setSelectedVersion(firstDoc.version);
        setSelectedType(firstDoc.doc_type);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchPurchaseOrder();
  }, [id]);

  useEffect(() => {
    if (purchaseOrder) setLoaded(true);
  }, [purchaseOrder]);

  // Reset local responses when document version or type changes
  useEffect(() => {
    setChecklistResponses({});
  }, [selectedVersion, selectedType]);

  const selectedDoc = purchaseOrder?.documents.find(
    (d: any) => d.version === +selectedVersion && d.doc_type === selectedType
  );

  // Choose the appropriate static checklist based on selectedType
  const activeChecklist = selectedType === 'BOM' ? initialBomChecklist : initialDrawingChecklist;

  // Check if all required items have been answered
  const hasAllChecklistResponses = () => {
    for (const category of activeChecklist) {
      for (const item of category.items) {
        if (item.required) {
          const response = checklistResponses[item.id];
          if (!response || !response.value) return false;
        }
      }
    }
    return true;
  };

  const handleChecklistUpdate = (itemId: number, value: string) => {
    setChecklistResponses(prev => ({
      ...prev,
      [itemId]: { value, remarks: prev[itemId]?.remarks || '' }
    }));
  };

  const handleChecklistRemarksUpdate = (itemId: number, remarksText: string) => {
    setChecklistResponses(prev => ({
      ...prev,
      [itemId]: { value: prev[itemId]?.value || '', remarks: remarksText }
    }));
  };

 const handleRunOCR = async () => {
  if (!selectedDoc) return;
  setRunningOCR(true);
  try {
    // 1. Run OCR on the selected document (Drawing or BOM)
    const response = await api.post(`/ocr/extract/${selectedDoc.id}`);
    const suggestions = response.data.suggestions || {};

    console.log('AI suggestions for', selectedDoc.doc_type, suggestions);

    // 2. Build a lookup with cleaned keys
    const cleanedSuggestions: Record<string, string> = {};
    for (const [key, value] of Object.entries(suggestions)) {
      // Remove all extra spaces, lower case, trim
      const clean = key.replace(/\s+/g, ' ').trim().toLowerCase();
      cleanedSuggestions[clean] = value as string;
    }

    // 3. Map to frontend checklist items
    const newResponses = { ...checklistResponses };

    // Use the active checklist (Drawing or BOM)
    activeChecklist.forEach(category => {
      category.items.forEach(item => {
        const cleanItemName = item.name.replace(/\s+/g, ' ').trim().toLowerCase();

        // 4. Try exact match first, then fallback to partial match
        let matchedValue = cleanedSuggestions[cleanItemName];
        if (!matchedValue) {
          // Fallback: find any suggestion whose key contains the item name (or vice versa)
          for (const [suggestionKey, suggestionValue] of Object.entries(cleanedSuggestions)) {
            if (suggestionKey.includes(cleanItemName) || cleanItemName.includes(suggestionKey)) {
              if (['yes', 'no', 'na'].includes(suggestionValue.toLowerCase())) {
                matchedValue = suggestionValue;
                break;
              }
            }
          }
        }

        if (matchedValue && ['Yes', 'No', 'NA'].includes(matchedValue)) {
          newResponses[item.id] = {
            value: matchedValue,
            remarks: checklistResponses[item.id]?.remarks || ''
          };
        }
      });
    });

    setChecklistResponses(newResponses);

    // 5. Refresh the purchase order to get updated OCR data
    await fetchPurchaseOrder();
  } catch (err) {
    console.error('OCR error:', err);
  } finally {
    setRunningOCR(false);
  }
};

  const handleDecision = async (status: string) => {
    if (!hasAllChecklistResponses()) {
      alert('Please provide responses for all required checklist items before making a decision.');
      return;
    }

    try {
      const payload: any = { status, remarks };
      if (status === 'Returned for Correction' && selectedDoc) {
        payload.version = selectedDoc.version;
      }
      await api.post(`/purchase-orders/${id}/status`, payload);
      navigate('/agency');
    } catch (err) {
      console.error(err);
    }
  };

  if (!purchaseOrder) return <div className="p-8 text-center">Loading...</div>;

  const latestDecision = purchaseOrder.history?.find(
    (h: any) => h.action === 'Status Changed' && (h.to_status === 'Approved' || h.to_status === 'Returned for Correction')
  );

  return (
    <div className="space-y-6 max-w-full mx-auto transition-opacity duration-500" style={{ opacity: loaded ? 1 : 0 }}>
      {/* Header */}
      <div className="flex items-center space-x-4 mb-6">
        <button onClick={() => navigate('/agency')} className="cursor-pointer text-gray-500 hover:text-gray-900">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-2xl font-bold text-gray-900">{purchaseOrder.title}</h2>
          <p className="text-sm text-gray-500">Vendor: {purchaseOrder.vendor_name}</p>
        </div>
        <div className="ml-auto">
          <StatusBadge status={purchaseOrder.status} size="sm" />
        </div>
      </div>

      {latestDecision && (
        <div className={`p-4 rounded-lg border ${latestDecision.to_status === 'Approved' ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
          <h4 className={`text-sm font-medium ${latestDecision.to_status === 'Approved' ? 'text-green-800' : 'text-red-800'}`}>
            Latest Decision: {latestDecision.to_status} ({formatDateTime(latestDecision.created_at)})
          </h4>
          <p className={`mt-1 text-sm ${latestDecision.to_status === 'Approved' ? 'text-green-700' : 'text-red-700'}`}>
            Remarks: {selectedDoc?.agency_remarks || 'No remarks provided.'}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-6 gap-6">
        {/* Left Column: Documents & OCR */}
        <div className="col-span-6 lg:col-span-3 space-y-6">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <select
                value={selectedVersion}
                onChange={(e) => setSelectedVersion(e.target.value)}
                className="block w-48 p-1 text-base border-2 border-gray-300 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm rounded-md"
              >
                {(() => {
  const versions = [...new Set(purchaseOrder.documents.map((d: any) => String(d.version)))] as string[];
  return versions.sort().map((version) => (
    <option key={version} value={version}>Version {version}</option>
  ));
})()}
              </select>
              <div className="flex space-x-2">
                <button
                  onClick={() => setSelectedType('BOM')}
                  className={`cursor-pointer px-4 py-2 text-xs font-medium rounded border ${
                    selectedType === 'BOM' ? 'bg-indigo-100 text-indigo-800 border-indigo-300' : 'bg-gray-100 text-gray-600 border-gray-300'
                  }`}
                >
                  BOM
                </button>
                <button
                  onClick={() => setSelectedType('Drawing')}
                  className={`cursor-pointer px-4 py-2 text-xs font-medium rounded border ${
                    selectedType === 'Drawing' ? 'bg-indigo-100 text-indigo-800 border-indigo-300' : 'bg-gray-100 text-gray-600 border-gray-300'
                  }`}
                >
                  Drawing
                </button>
              </div>
            </div>

            {selectedDoc ? (
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center">
                    <FileText className="w-5 h-5 text-gray-400 mr-3" />
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {selectedDoc.file_name} <span className="text-xs text-indigo-600">[{selectedDoc.doc_type}]</span>
                      </p>
                      <p className="text-xs text-gray-500">Uploaded on {formatDateTime(selectedDoc.uploaded_at)}</p>
                      <div className="mt-3 space-y-2">
                        {selectedDoc.vendor_remarks && (
                          <div className="flex justify-start">
                            <div className="bg-blue-100 border border-blue-200 rounded-lg px-3 py-2 max-w-xs">
                              <div className="text-xs text-blue-600 font-medium mb-1">Vendor Remarks</div>
                              <div className="text-sm text-blue-800">"{selectedDoc.vendor_remarks}"</div>
                            </div>
                          </div>
                        )}
                        {purchaseOrder.submissions?.[0]?.agency_remarks && (
                          <div className="flex justify-end">
                            <div className="bg-green-100 border border-green-200 rounded-lg px-3 py-2 max-w-xs">
                              <div className="text-xs text-green-600 font-medium mb-1">Agency Remarks</div>
                              <div className="text-sm text-green-800">"{purchaseOrder.submissions[0].agency_remarks}"</div>
                            </div>
                          </div>
                        )}
                        {selectedDoc.agency_remarks && (
                          <div className="flex justify-end">
                            <div className="bg-purple-100 border border-purple-200 rounded-lg px-3 py-2 max-w-xs">
                              <div className="text-xs text-purple-600 font-medium mb-1">Agency Remarks</div>
                              <div className="text-sm text-purple-800">"{selectedDoc.agency_remarks}"</div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <a
                    href={`/${selectedDoc.file_path}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-indigo-600 hover:text-indigo-900 font-medium"
                  >
                    Download Document
                  </a>
                </div>

                <div className="mt-6 border-t border-gray-100 pt-6">
                  <div className="flex justify-between items-center mb-4">
                    <h4 className="text-md font-medium text-gray-900 flex items-center">
                      <Cpu className="w-4 h-4 mr-2 text-indigo-500" />
                      AI Based Drawing/BOM Extraction
                    </h4>
                    <button
                      onClick={handleRunOCR}
                      disabled={runningOCR}
                      className="cursor-pointer relative overflow-hidden px-3 py-1.5 bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-xs font-medium rounded shadow-lg shadow-indigo-500/50 hover:shadow-xl hover:shadow-indigo-500/70 hover:scale-105 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed ring-4 ring-white/50"
                    >
                      <span className="relative z-10 flex items-center">
                        {runningOCR ? <><Loader2 className="w-3 h-3 mr-1 animate-spin" /> Processing...</> : <><Scan className="w-3 h-3 mr-1" /> Analyze</>}
                      </span>
                    </button>
                  </div>

                  {selectedDoc.ocrResult ? (
                    <OCRResultViewer markdown={selectedDoc.ocrResult.markdown_output} />
                  ) : (
                    <div className="text-center py-8 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                      <p className="text-sm text-gray-500">No AI analysis available for this version yet. Run the analysis to extract data and auto-fill the checklist.</p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-6 text-center text-sm text-gray-500">No documents uploaded.</div>
            )}
          </div>
        </div>

        {/* Right Column: Static Checklist */}
        <div className="space-y-6 col-span-6 lg:col-span-3">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100">
              <h3 className="text-lg font-medium text-gray-900">
                {selectedType === 'BOM' ? 'CHECK-OFF LIST FOR BOM' : 'CHECK-OFF LIST FOR DRAWINGS'}
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                {purchaseOrder.status === 'Approved'
                  ? 'Final vetting decisions and remarks'
                  : `For Version ${selectedDoc?.version} - All required (*) responses needed before deciding`}
              </p>
            </div>
            <div className="p-6 space-y-6 h-[68vh] overflow-y-auto">
              {activeChecklist.map((category) => (
                <div key={category.id} className="space-y-3">
                  <h4 className="font-semibold text-gray-800 text-sm border-l-2 border-indigo-400 pl-2">
                    {category.category}
                  </h4>
                  {category.items.map((item) => {
                    const response = checklistResponses[item.id];
                    const currentValue = response?.value || '';
                    const currentRemarks = response?.remarks || '';
                    const isRequired = item.required;

                    return (
                      <div key={item.id} className="ml-4 space-y-2 pb-2 border-b border-gray-100 last:border-0">
                        <p className="text-sm font-medium text-gray-900 flex items-start">
                          {item.name}
                          {isRequired && !currentValue && purchaseOrder.status !== 'Approved' && (
                            <span className="ml-1 text-xs text-red-500 font-medium">*</span>
                          )}
                        </p>
                        {/* AI suggestion placeholder – could be extended */}
                        {selectedDoc?.ocrResult && false && (
                          <div className="flex items-start bg-indigo-50 p-2 rounded text-xs text-indigo-800 mb-2">
                            <Cpu className="w-3 h-3 mr-1 mt-0.5 flex-shrink-0" />
                            <span>AI Suggests: Yes (example)</span>
                          </div>
                        )}
                        {purchaseOrder.status === 'Approved' && currentValue ? (
                          <div className="flex items-start bg-green-50 p-2 rounded text-xs text-green-800">
                            <CheckCircle className="w-3 h-3 mr-1 mt-0.5 flex-shrink-0" />
                            <span>
                              <span className="font-semibold">Vetting Decision: {currentValue}</span>
                              {currentRemarks && <span className="block mt-0.5 opacity-80">{currentRemarks}</span>}
                            </span>
                          </div>
                        ) : (
                          <div className="flex space-x-2">
                            {item.options.map((val) => (
                              <button
                                key={val}
                                onClick={() => purchaseOrder.status !== 'Approved' && handleChecklistUpdate(item.id, val)}
                                disabled={purchaseOrder.status === 'Approved'}
                                className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors ${
                                  currentValue === val
                                    ? val === 'Yes'
                                      ? 'bg-green-100 border-green-200 text-green-800'
                                      : val === 'No'
                                      ? 'bg-red-100 border-red-200 text-red-800'
                                      : 'bg-gray-200 border-gray-300 text-gray-800'
                                    : purchaseOrder.status === 'Approved'
                                    ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
                                    : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                                }`}
                              >
                                {val}
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="mt-2">
                          <input
                            type="text"
                            value={currentRemarks}
                            onChange={(e) => purchaseOrder.status !== 'Approved' && handleChecklistRemarksUpdate(item.id, e.target.value)}
                            disabled={purchaseOrder.status === 'Approved'}
                            placeholder={purchaseOrder.status === 'Approved' ? 'Saved remarks' : 'Additional remarks (optional)'}
                            className={`w-full px-2 py-1 text-xs border rounded focus:ring-indigo-500 focus:border-indigo-500 ${
                              purchaseOrder.status === 'Approved'
                                ? 'border-gray-200 bg-gray-50 text-gray-600 cursor-not-allowed'
                                : 'border-gray-200'
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
              {!selectedDoc && <p className="text-sm text-gray-500 text-center">No document selected.</p>}
            </div>
          </div>

          {purchaseOrder.status !== 'Approved' && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="px-6 py-4 border-b border-gray-100">
                <h3 className="text-lg font-medium text-gray-900">Vetting Decision</h3>
                <p className="text-xs text-gray-500 mt-1">Review checklist and make final decision</p>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Remarks / Observations</label>
                  <textarea
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    rows={3}
                    placeholder="Required if returning for correction..."
                  />
                </div>
                <div className="flex space-x-3">
                  <button
                    onClick={() => handleDecision('Returned for Correction')}
                    disabled={!remarks || !hasAllChecklistResponses()}
                    className="flex-1 flex justify-center items-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <XCircle className="w-4 h-4 mr-2" />
                    Return
                  </button>
                  <button
                    onClick={() => handleDecision('Approved')}
                    disabled={!hasAllChecklistResponses()}
                    className="flex-1 flex justify-center items-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <CheckCircle className="w-4 h-4 mr-2" />
                    Approve
                  </button>
                </div>
                {!hasAllChecklistResponses() && (
                  <p className="text-xs text-red-600 mt-2 text-center">
                    Please complete all required checklist items before making a decision.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};