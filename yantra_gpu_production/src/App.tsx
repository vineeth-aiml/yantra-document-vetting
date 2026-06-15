import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Login } from './pages/Login';
import { Layout } from './components/Layout';
import { VendorDashboard } from './pages/VendorDashboard';
import { VendorNewPurchaseOrder } from './pages/VendorNewPurchaseOrder';
import { VendorPurchaseOrderDetails } from './pages/VendorPurchaseOrderDetails';
import { VettingDashboard } from './pages/VettingDashboard';
import { VettingPurchaseOrderDetails } from './pages/VettingPurchaseOrderDetails';
import { VettingApprovedDashboard } from './pages/VettingApprovedDashboard';
import { VettingReturnedDashboard } from './pages/VettingReturnedDashboard';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Default URL opens login directly: http://localhost:3000 */}
        <Route path="/" element={<Login />} />
        <Route path="/login" element={<Login />} />

        {/* Authenticated application routes */}
        <Route element={<Layout />}>
          {/* Vendor Routes */}
          <Route path="/vendor" element={<VendorDashboard />} />
          <Route path="/vendor/purchase-order/new" element={<VendorNewPurchaseOrder />} />
          <Route path="/vendor/purchase-order/:id" element={<VendorPurchaseOrderDetails />} />
          

          {/* Vetting Agency Routes */}
          <Route path="/agency" element={<VettingDashboard />} />
          <Route path="/agency/approved" element={<VettingApprovedDashboard />} />
          <Route path="/agency/returned" element={<VettingReturnedDashboard />} />
          <Route path="/agency/purchase-order/:id" element={<VettingPurchaseOrderDetails />} />
        </Route>

        {/* Unknown routes go to login */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
