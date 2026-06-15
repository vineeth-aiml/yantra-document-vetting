import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const StatusBadge = ({ status , size}: { status: string, size: 'sm' | 'md' | 'lg' }) => {
  const statusStyles: Record<string, string> = {
    'Draft': 'bg-gray-100 text-gray-800',
    'Submitted': 'bg-blue-100 text-blue-800',
    'Under Review': 'bg-yellow-100 text-yellow-800',
    'Returned for Correction': 'bg-red-100 text-red-800',
    'Resubmitted': 'bg-indigo-100 text-indigo-800',
    'Approved': 'bg-green-100 text-green-800',
  };

  return (
    <span className={twMerge(clsx(`px-${size === 'sm' ? '2' : size === 'md' ? '2.5' : '3'} py-${size === 'sm' ? '1' : size === 'md' ? '1.5' : '2'} rounded-full text-${size === 'sm' ? 'xs' : size === 'md' ? 'sm' : 'base'} font-${size === 'sm' ? 'light' : size === 'md' ? 'medium' : 'medium'}`, statusStyles[status] || 'bg-gray-100 text-gray-800'))}>
      {status}
    </span>
  );
};
