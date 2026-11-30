export const hospitalDashboardDemo = {
  hospitalName: 'HealthNav Demo Hospital',
  administratorName: 'Hospital Administrator',
  statistics: [
    { label: 'Total Doctors', value: 24, change: 'Across active departments', icon: 'doctors' },
    { label: 'Total Departments', value: 8, change: 'Care specialties listed', icon: 'departments' },
    { label: 'Total Facilities', value: 12, change: 'Services and amenities', icon: 'facilities' },
    { label: 'Pending Doctor Requests', value: 3, change: 'Awaiting review', icon: 'requests' },
  ],
  profileCompletion: 82,
  profileChecklist: [
    { label: 'Hospital name and overview', complete: true, to: '/hospital/profile' },
    { label: 'Address and contact details', complete: true, to: '/hospital/profile' },
    { label: 'Departments added', complete: true, to: '/hospital/departments' },
    { label: 'Facilities and services listed', complete: true, to: '/hospital/facilities' },
    { label: 'Hospital images added', complete: false, to: '/hospital/profile' },
  ],
  recentActivity: [
    { title: 'Doctor profile updated', detail: 'Dr. Anaya Rao · Cardiology', time: 'Today, 10:24 AM', type: 'doctor' },
    { title: 'New doctor request received', detail: 'Dr. Rohan Iyer · Neurology', time: 'Today, 9:10 AM', type: 'request' },
    { title: 'Facility information reviewed', detail: 'Diagnostic Imaging', time: 'Yesterday, 3:45 PM', type: 'facility' },
    { title: 'Department profile updated', detail: 'General Medicine', time: 'Yesterday, 11:30 AM', type: 'department' },
  ],
};
