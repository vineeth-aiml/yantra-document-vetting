import React, { useEffect, useState } from 'react';
import api from '../services/api';
import { useNavigate } from 'react-router-dom';
import { Folder } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateTime } from '../utils/date';

export const VettingDashboard = () => {
  const [purchaseOrders, setPurchaseOrders] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;
  const [loaded, setLoaded] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchPurchaseOrders = async () => {
      try {
        const res = await api.get('/purchase-orders/agency');
        setPurchaseOrders(res.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoaded(true);
      }
    };
    fetchPurchaseOrders();
  }, []);

  return (
    <div className="space-y-6 max-w-full mx-auto px-4"> {/* Changed to max-w-full to use all available width */}
      <div className="flex justify-between items-end mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 tracking-tight">Pending Reviews</h2>
          <p className="mt-2 text-sm text-gray-600">Review and vet submitted vendor purchase orders.</p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden transition-opacity duration-500" style={{opacity: loaded ? 1 : 0}}>
        <div className="px-6 py-4">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
            placeholder="Search purchase orders..."
            className="w-full max-w-md px-4 py-2 border border-gray-300 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 mb-4"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse table-fixed"> {/* Using table-fixed for precise column control */}
            <thead>
              <tr className="bg-indigo-50 border-b border-gray-100 text-xs font-medium text-indigo-500 uppercase tracking-wider">
                <th className="px-3 py-3 w-[12%]">Vendor Name</th>
                <th className="px-3 py-3 w-[10%]">PO No.</th>
                <th className="px-3 py-3 w-[15%]">Purchase Order Title</th>
                <th className="px-3 py-3 w-[15%]">Created Date</th>
                <th className="px-3 py-3 w-[15%]">Last Updated</th>
                <th className="px-3 py-3 w-[10%]">Status</th>
                <th className="px-3 py-3 w-[10%] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {purchaseOrders
                .filter(po => po.title.toLowerCase().includes(searchQuery.toLowerCase()))
                .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                .map((purchaseOrder) => (
                <tr key={purchaseOrder.id} className="hover:bg-gray-50/50 transition-colors cursor-pointer" onClick={() => navigate(`/agency/purchase-order/${purchaseOrder.id}`)}>
                  <td className="px-3 py-3 whitespace-nowrap text-sm font-medium text-gray-900 truncate">
                    {purchaseOrder.vendor_name}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                    {purchaseOrder.po_number || `PO - ${purchaseOrder.id}`}
                  </td>
                  <td className="px-3 py-3 text-sm text-gray-600 flex items-center truncate">
                    <Folder className="w-4 h-4 mr-2 text-indigo-400 flex-shrink-0" />
                    <span className="truncate">{purchaseOrder.title}</span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-500">
                    {formatDateTime(purchaseOrder.created_at)}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-500">
                    {formatDateTime(purchaseOrder.updated_at)}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <StatusBadge status={purchaseOrder.status} />
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-right text-sm font-medium">
                    <button className="text-indigo-600 hover:text-indigo-900">Review</button>
                  </td>
                </tr>
              ))}
              {purchaseOrders.filter(po => po.title.toLowerCase().includes(searchQuery.toLowerCase())).length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-sm text-gray-500">
                    No purchase orders pending review.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="px-6 py-4 flex justify-between items-center">
          <button
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(p => p - 1)}
            className="px-3 py-1 bg-indigo-100 rounded disabled:opacity-50"
          >Previous</button>
          <span className="text-sm text-indigo-600">
            Page {currentPage} of {Math.ceil(purchaseOrders.filter(po => po.title.toLowerCase().includes(searchQuery.toLowerCase())).length / itemsPerPage) || 1}
          </span>
          <button
            disabled={currentPage >= Math.ceil(purchaseOrders.filter(po => po.title.toLowerCase().includes(searchQuery.toLowerCase())).length / itemsPerPage)}
            onClick={() => setCurrentPage(p => p + 1)}
            className="px-3 py-1 bg-indigo-100 rounded disabled:opacity-50"
          >Next</button>
        </div>
      </div>
    </div>
  );
};