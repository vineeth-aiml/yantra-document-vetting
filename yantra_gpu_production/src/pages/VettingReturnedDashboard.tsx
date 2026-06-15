import React, { useEffect, useState } from 'react';
import api from '../services/api';
import { useNavigate } from 'react-router-dom';
import { Folder, AlertCircle } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateTime } from '../utils/date';

export const VettingReturnedDashboard = () => {
  const [purchaseOrders, setPurchaseOrders] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;
  const [loaded, setLoaded] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchPurchaseOrders = async () => {
      try {
        console.log('Fetching from:/purchase-orders/agency/returned');
        const res = await api.get('/purchase-orders/agency/returned');
        console.log('Response:', res);
        if (Array.isArray(res.data)) {
          setPurchaseOrders(res.data);
        } else {
          console.error('API response is not an array:', res.data);
          setPurchaseOrders([]);
        }
      } catch (err: any) {
        console.error('Error fetching returned purchase orders:', err);
        if (err.response) {
          console.error('Response status:', err.response.status);
          console.error('Response headers:', err.response.headers);
          console.error('Response data:', err.response.data);
        }
        setPurchaseOrders([]);
      } finally {
        setLoaded(true);
      }
    };
    fetchPurchaseOrders();
  }, []);

  return (
    <div className="space-y-6 max-w-full mx-auto px-4">
      <div className="flex justify-between items-end mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 tracking-tight">Returned Purchase Orders</h2>
          <p className="mt-2 text-sm text-gray-600">Purchase orders returned to vendors for corrections.</p>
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
          <table className="w-full text-left border-collapse table-fixed">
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
                    <StatusBadge status={purchaseOrder.status} size='sm' />
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-right text-sm font-medium">
                    <button className="cursor-pointer text-indigo-600 hover:text-indigo-900">View Details</button>
                  </td>
                </tr>
              ))}
              {purchaseOrders.filter(po => po.title.toLowerCase().includes(searchQuery.toLowerCase())).length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-sm text-gray-500 flex flex-col items-center justify-center">
                    <AlertCircle className="w-8 h-8 text-gray-300 mb-2" />
                    No returned purchase orders.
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