import React, { useState } from 'react';
import { Route, Routes, useNavigate } from 'react-router-dom';
import {
  Award,
  Briefcase,
  Cake,
  CalendarCheck,
  ClipboardList,
  FileSpreadsheet,
  FolderKanban,
  GraduationCap,
  IndianRupee,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  Trash2,
  Users,
} from 'lucide-react';
import DashboardLayout from '../../components/layout/DashboardLayout';
import BirthdaysView from '../../components/shared/BirthdaysView';
import CollegesView from '../../components/shared/CollegesView';
import ProfileView from '../../components/shared/ProfileView';
import ProjectsView from '../../components/shared/ProjectsView';
import RecycleBinView from '../../components/shared/RecycleBinView';
import { FeesManagementView } from '../../components/shared/FeesView';
import { LiveAttendanceView, TasksAndVerifyView } from '../../components/shared/OpsViews';
import {
  AnnouncementsSection,
  SupportQueriesSection,
} from '../../components/shared/AnnouncementsAndSupport';
import {
  AdminBatchesView,
  AdminDomainsAndMentorsView,
  AdminLettersView,
  AdminOverview,
  AdminReportsView,
  AdminStudentsView,
} from './AdminViews';

const NAV_ITEMS = [
  { path: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/admin/students', label: 'Students', icon: Users },
  { path: '/admin/batches', label: 'Internships', icon: FolderKanban },
  { path: '/admin/projects', label: 'Projects & Teams', icon: Briefcase },
  { path: '/admin/colleges', label: 'Colleges', icon: GraduationCap },
  { path: '/admin/tasks', label: 'Tasks & Verify', icon: ClipboardList },
  { path: '/admin/attendance', label: 'Live Attendance', icon: CalendarCheck },
  { path: '/admin/domains', label: 'Domains & Mentors', icon: Layers },
  { path: '/admin/letters', label: 'Letters & Register', icon: Award },
  { path: '/admin/fees', label: 'Fees & Receipts', icon: IndianRupee },
  { path: '/admin/birthdays', label: 'Birthdays', icon: Cake },
  { path: '/admin/reports', label: 'Reports & Exports', icon: FileSpreadsheet },
  { path: '/admin/announcements', label: 'Announcements', icon: Megaphone },
  { path: '/admin/support', label: 'Support Inbox', icon: LifeBuoy },
  { path: '/admin/recycle-bin', label: 'Recycle Bin', icon: Trash2 },
];

export default function AdminPortal() {
  const [globalSearch, setGlobalSearch] = useState('');
  const navigate = useNavigate();

  return (
    <DashboardLayout
      navItems={NAV_ITEMS}
      title="Admin Control Center"
      subtitle="Approve interns, allocate batches, assign tasks & attendance, manage letters & support"
      onGlobalSearch={setGlobalSearch}
    >
      <Routes>
        <Route
          index
          element={<AdminOverview onNavigate={(sub) => navigate(`/admin/${sub}`)} />}
        />
        <Route path="students" element={<AdminStudentsView globalSearch={globalSearch} />} />
        <Route path="batches" element={<AdminBatchesView />} />
        <Route path="projects" element={<ProjectsView role="admin" globalSearch={globalSearch} />} />
        <Route path="colleges" element={<CollegesView />} />
        <Route path="tasks" element={<TasksAndVerifyView />} />
        <Route path="attendance" element={<LiveAttendanceView />} />
        <Route path="domains" element={<AdminDomainsAndMentorsView />} />
        <Route path="letters" element={<AdminLettersView globalSearch={globalSearch} />} />
        <Route path="fees" element={<FeesManagementView globalSearch={globalSearch} />} />
        <Route path="birthdays" element={<BirthdaysView role="admin" globalSearch={globalSearch} />} />
        <Route path="reports" element={<AdminReportsView />} />
        <Route path="announcements" element={<AnnouncementsSection />} />
        <Route path="support" element={<SupportQueriesSection />} />
        <Route path="recycle-bin" element={<RecycleBinView />} />
        <Route path="profile" element={<ProfileView />} />
      </Routes>
    </DashboardLayout>
  );
}
