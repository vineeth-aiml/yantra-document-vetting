import React from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { LogOut, LayoutDashboard, FileUp, FileText, Settings, AlertCircle } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import logo from "../assets/logo.png";

export const Layout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const userStr = localStorage.getItem('user');
  const user = userStr ? JSON.parse(userStr) : null;

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  if (!user) {
    navigate('/login');
    return null;
  }

  const vendorLinks = [
    { name: 'My POs', path: '/vendor', icon: LayoutDashboard },
    { name: 'Returned POs', path: '/agency/returned', icon: AlertCircle },
    { name: 'Approved POs', path: '/agency/approved', icon: FileText },
  ];

  const agencyLinks = [
    { name: 'Pending Reviews', path: '/agency', icon: LayoutDashboard },
    { name: 'Returned POs', path: '/agency/returned', icon: AlertCircle },
    { name: 'Approved POs', path: '/agency/approved', icon: FileText },
  ];

  const links = user.role === 'Vendor' ? vendorLinks : agencyLinks;

  return (
    <>
      {/* CSS for the animated tactical pattern */}
      <style>
        {`
          @keyframes strip-drift {
            0% { background-position: 0% 0%; }
            100% { background-position: 100% 100%; }
          }

          @keyframes strip-pulse {
            0%, 100% { opacity: 0.15; }
            50% { opacity: 0.35; }
          }

          .tactical-strips {
            background-image: repeating-linear-gradient(
              45deg,
              rgba(109,40,217,0.15) 0px,
              rgba(109,40,217,0.15) 1px,
              transparent 1px,
              transparent 30px
            );
            animation: strip-drift 20s linear infinite,
                       strip-pulse 5s ease-in-out infinite;
          }
        `}
      </style>

      <div className="flex h-screen bg-gray-50 font-sans">
        {/* Sidebar – violet accent gradient */}
        <aside className="w-52 border-r border-violet-200 flex flex-col bg-gradient-to-b from-white to-violet-50">
          {/* Logo */}
          <div className="h-16 flex items-center px-6 border-b border-violet-100">
            <img src={logo} alt="Yantra Drishti" className="h-8 w-auto" />
          </div>

          <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
            {links.map((link) => {
              const Icon = link.icon;
              const isActive = location.pathname === link.path;
              return (
                <button
                  key={link.path}
                  onClick={() => navigate(link.path)}
                  className={twMerge(
                    clsx(
                      'flex items-center w-full px-3 py-2.5 text-sm font-medium rounded-lg transition-colors group',
                      isActive
                        ? 'bg-violet-100 text-violet-800'
                        : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
                    )
                  )}
                >
                  <Icon
                    className={clsx(
                      'mr-3 w-5 h-5 flex-shrink-0',
                      isActive ? 'text-violet-600' : 'text-gray-400 group-hover:text-gray-500'
                    )}
                  />
                  {link.name}
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-violet-100">
            <div
              className="flex items-center px-3 py-2 text-sm font-medium text-gray-700 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
              onClick={handleLogout}
            >
              <LogOut className="mr-3 w-5 h-5 text-gray-400" />
              Logout
            </div>
          </div>
        </aside>

        {/* Main content area */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {/* Header */}
          <header className="h-16 bg-white border-b shadow-sm border-violet-100 flex items-center justify-between px-8">
            <div className="flex-1"></div>
            <div className="text-3xl font-bold text-violet-700 tracking-tight font-['Orbitron']">
              Yantra Drishti
            </div>
            <div className="flex-1 flex justify-end items-center space-x-4">
              <span className="text-sm font-medium text-gray-600">
                {user.name} ({user.role})
              </span>
              <div className="w-8 h-8 rounded-full bg-violet-100 flex items-center justify-center text-violet-700 font-bold">
                {user.name.charAt(0)}
              </div>
            </div>
          </header>

          {/* Content with tactical strip background */}
          <div className="flex-1 overflow-y-auto p-8 relative">
            {/* Animated tactical pattern overlay */}
            <div className="absolute inset-0 z-0 pointer-events-none tactical-strips" />
            {/* Child routes rendered above the pattern */}
            <div className="relative z-10">
              <Outlet />
            </div>
          </div>
        </main>
      </div>
    </>
  );
};