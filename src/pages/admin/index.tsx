import React from 'react';

import AdminLayout from '../../components/AdminLayout';
import MentorConfig from '../../components/MentorConfig';
import PerformanceAnalytics from '../../components/PerformanceAnalytics';
import SessionLogs from '../../components/SessionLogs';

export default function AdminHome() {
  return (
    <AdminLayout>
      <div className="flex gap-6 h-[calc(100vh-120px)] overflow-hidden">
        {/* Left Column */}
        <div className="flex-1 flex flex-col gap-6 overflow-hidden">
          <MentorConfig />
          <PerformanceAnalytics />
        </div>
        {/* Right Column */}
        <div className="flex-1 overflow-hidden">
          <SessionLogs />
        </div>
      </div>
    </AdminLayout>
  );
}
