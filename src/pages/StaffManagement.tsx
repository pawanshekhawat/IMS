import React, { useState, useEffect } from 'react';
import {
  Users,
  Clock,
  IndianRupee,
  Edit3,
  Trash2,
  CheckCircle2,
  Save,
  Calendar,
  Plus,
} from 'lucide-react';
import { Header } from '../components/layout/Header';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Table, type TableColumn } from '../components/ui/Table';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { dataService } from '../services/dataService';
import type {
  AttendanceStatus,
  StaffAttendance,
  StaffMember,
  StaffSalaryPayment,
} from '../types';
import { StaffCrudModal } from '../crud/StaffCrudModal';
import { StaffSalaryModal } from '../crud/StaffSalaryModal';

interface AttendanceDraft {
  status: AttendanceStatus;
  arrivingTime: string;
  leavingTime: string;
  notes: string;
}

export const StaffManagement: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'directory' | 'attendance' | 'salary'>('directory');
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [attendanceList, setAttendanceList] = useState<StaffAttendance[]>([]);
  const [salaryList, setSalaryList] = useState<StaffSalaryPayment[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Attendance Controls
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [attendanceDrafts, setAttendanceDrafts] = useState<Record<string, AttendanceDraft>>({});
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [attFeedback, setAttFeedback] = useState<string | null>(null);
  const [attendanceRecordMonth, setAttendanceRecordMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [attendanceRecordStaffId, setAttendanceRecordStaffId] = useState<string>('ALL');

  // Salary Month & Year Controls
  const [salaryYear, setSalaryYear] = useState<number>(() => new Date().getFullYear());
  const [salaryMonthFilter, setSalaryMonthFilter] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [showAllSalaryMonths, setShowAllSalaryMonths] = useState(false);

  // Modals
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [staffToEdit, setStaffToEdit] = useState<StaffMember | null>(null);
  const [isSalaryModalOpen, setIsSalaryModalOpen] = useState(false);
  const [salaryToEdit, setSalaryToEdit] = useState<StaffSalaryPayment | null>(null);
  const [defaultSalaryStaffId, setDefaultSalaryStaffId] = useState<string | undefined>(undefined);
  const [defaultSalaryMonth, setDefaultSalaryMonth] = useState<string | undefined>(undefined);

  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({ isOpen: false, title: '', message: '' });

  const loadData = async (forceRefresh = false) => {
    const [mList, aList, sList] = await Promise.all([
      dataService.getStaffMembers(forceRefresh),
      dataService.getStaffAttendance(forceRefresh),
      dataService.getStaffSalaries(forceRefresh),
    ]);
    setStaffList(mList);
    setAttendanceList(aList);
    setSalaryList(sList);
  };

  useEffect(() => {
    loadData(false);
  }, []);

  // Sync draft rows whenever staffList, attendanceList, or attendanceDate changes
  useEffect(() => {
    const nextDrafts: Record<string, AttendanceDraft> = {};
    staffList.forEach(st => {
      const existing = attendanceList.find(a => a.staffId === st.id && a.date === attendanceDate);
      nextDrafts[st.id] = {
        status: existing?.status || 'Present',
        arrivingTime: existing?.arrivingTime || st.defaultArrivingTime || '09:00',
        leavingTime: existing?.leavingTime || st.defaultLeavingTime || '17:00',
        notes: existing?.notes || '',
      };
    });
    setAttendanceDrafts(nextDrafts);
  }, [staffList, attendanceList, attendanceDate]);

  const currentMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

  const getMonthAttendanceSummary = (staffId: string, ym: string) => {
    const recs = attendanceList.filter(a => a.staffId === staffId && a.date.startsWith(ym));
    return {
      present: recs.filter(r => r.status === 'Present').length,
      halfDay: recs.filter(r => r.status === 'Half-Day').length,
      absent: recs.filter(r => r.status === 'Absent').length,
      leave: recs.filter(r => r.status === 'Leave').length,
    };
  };

  const handleDraftChange = (staffId: string, patch: Partial<AttendanceDraft>) => {
    const member = staffList.find(s => s.id === staffId);
    setAttendanceDrafts(prev => ({
      ...prev,
      [staffId]: {
        ...(prev[staffId] || {
          status: 'Present',
          arrivingTime: member?.defaultArrivingTime || '09:00',
          leavingTime: member?.defaultLeavingTime || '17:00',
          notes: '',
        }),
        ...patch,
      },
    }));
  };

  const syncFixedShiftIfChanged = async (member: StaffMember, d: AttendanceDraft): Promise<boolean> => {
    if (d.status === 'Absent' || d.status === 'Leave') return false;
    const prevArr = member.defaultArrivingTime || '09:00';
    const prevLeave = member.defaultLeavingTime || '17:00';
    if (d.arrivingTime && d.leavingTime && (d.arrivingTime !== prevArr || d.leavingTime !== prevLeave)) {
      await dataService.updateStaffMember(member.id, {
        defaultArrivingTime: d.arrivingTime,
        defaultLeavingTime: d.leavingTime,
      });
      return true;
    }
    return false;
  };

  const handleSaveSingleAttendance = async (member: StaffMember) => {
    const d = attendanceDrafts[member.id];
    if (!d) return;
    setSavingAttendance(true);
    try {
      await dataService.upsertStaffAttendance({
        staffId: member.id,
        staffName: member.name,
        date: attendanceDate,
        status: d.status,
        arrivingTime: d.status === 'Absent' || d.status === 'Leave' ? '' : d.arrivingTime,
        leavingTime: d.status === 'Absent' || d.status === 'Leave' ? '' : d.leavingTime,
        notes: d.notes.trim() || undefined,
      });
      const shiftUpdated = await syncFixedShiftIfChanged(member, d);
      await loadData();
      setAttFeedback(
        shiftUpdated
          ? `Saved attendance for ${member.name} (${attendanceDate}) & fixed default shift to ${d.arrivingTime}–${d.leavingTime}`
          : `Saved attendance for ${member.name} (${attendanceDate})`
      );
      setTimeout(() => setAttFeedback(null), 4000);
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleSaveAllAttendance = async () => {
    const activeMembers = staffList.filter(s => s.status === 'Active');
    if (activeMembers.length === 0) return;
    setSavingAttendance(true);
    try {
      let fixedShiftsUpdated = 0;
      for (const member of activeMembers) {
        const d = attendanceDrafts[member.id];
        if (!d) continue;
        await dataService.upsertStaffAttendance({
          staffId: member.id,
          staffName: member.name,
          date: attendanceDate,
          status: d.status,
          arrivingTime: d.status === 'Absent' || d.status === 'Leave' ? '' : d.arrivingTime,
          leavingTime: d.status === 'Absent' || d.status === 'Leave' ? '' : d.leavingTime,
          notes: d.notes.trim() || undefined,
        });
        if (await syncFixedShiftIfChanged(member, d)) {
          fixedShiftsUpdated++;
        }
      }
      await loadData();
      setAttFeedback(
        fixedShiftsUpdated > 0
          ? `Saved attendance for ${activeMembers.length} staff & updated fixed shift timings for ${fixedShiftsUpdated} staff!`
          : `Saved attendance for all ${activeMembers.length} active staff on ${attendanceDate}!`
      );
      setTimeout(() => setAttFeedback(null), 4000);
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleDeleteStaff = (m: StaffMember) => {
    setConfirmDialog({
      isOpen: true,
      title: `Remove Staff "${m.name}"?`,
      message: `Delete ${m.name} from staff directory? Historical attendance and salary logs remain intact.`,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        await dataService.deleteStaffMember(m.id);
        await loadData();
      },
    });
  };

  const handleDeleteSalary = (sal: StaffSalaryPayment) => {
    setConfirmDialog({
      isOpen: true,
      title: `Delete Salary Entry?`,
      message: `Delete salary record for ${sal.staffName} (${sal.salaryMonth} • ₹${sal.netAmount.toLocaleString('en-IN')})?`,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        await dataService.deleteStaffSalary(sal.id);
        await loadData();
      },
    });
  };

  const filteredStaff = staffList.filter(s => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.role.toLowerCase().includes(q) ||
      (s.phone || '').toLowerCase().includes(q)
    );
  });

  const filteredSalaries = salaryList.filter(s => {
    if (!showAllSalaryMonths && s.salaryMonth !== salaryMonthFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      if (!s.staffName.toLowerCase().includes(q) && !s.salaryMonth.includes(q)) return false;
    }
    return true;
  });

  const totalBasePayroll = staffList
    .filter(s => s.status === 'Active')
    .reduce((sum, s) => sum + (s.monthlySalary || 0), 0);

  // Per-(staffId, salaryMonth) cumulative summary for the current filter
  const getStaffMonthPaySummary = (staffId: string, month: string, fallbackBase = 0) => {
    const staffMember = staffList.find(st => st.id === staffId);
    const entries = salaryList
      .filter(p => p.staffId === staffId && p.salaryMonth === month)
      .sort((a, b) => (a.payingDate || a.createdAt).localeCompare(b.payingDate || b.createdAt));
    const expectedSalary = staffMember?.monthlySalary || entries[0]?.baseSalary || fallbackBase;
    const totalPaid = entries.reduce((sum, e) => sum + (e.paidAmount || 0), 0);
    return {
      entries,
      expectedSalary,
      totalPaid,
      pending: Math.max(0, expectedSalary - totalPaid),
      advance: Math.max(0, totalPaid - expectedSalary),
    };
  };

  const totalSalaryPaidInFilter = filteredSalaries.reduce((sum, s) => sum + (s.paidAmount || 0), 0);
  const uniqueFilterGroups = Array.from(new Set(filteredSalaries.map(s => `${s.staffId}::${s.salaryMonth}`)));
  const totalSalaryNetInFilter = uniqueFilterGroups.reduce((sum, key) => {
    const [sid, ym] = key.split('::');
    const rowSample = filteredSalaries.find(s => s.staffId === sid && s.salaryMonth === ym);
    return sum + getStaffMonthPaySummary(sid, ym, rowSample?.netAmount || 0).expectedSalary;
  }, 0);
  const totalSalaryPendingInFilter = Math.max(0, totalSalaryNetInFilter - totalSalaryPaidInFilter);
  const totalSalaryAdvanceInFilter = Math.max(0, totalSalaryPaidInFilter - totalSalaryNetInFilter);

  const staffColumns: TableColumn<StaffMember>[] = [
    {
      header: 'Staff Name & Role',
      accessor: (s) => (
        <div>
          <div style={{ fontWeight: 800, fontSize: '13.5px', color: 'var(--color-neutral-900)' }}>{s.name}</div>
          <div style={{ fontSize: '11.5px', color: 'var(--color-primary-800)', fontWeight: 600 }}>{s.role}</div>
        </div>
      ),
    },
    {
      header: 'Mobile & Shift Timing',
      accessor: (s) => (
        <div>
          <div style={{ fontWeight: 700, fontSize: '12.5px', color: s.phone ? '#0F172A' : '#94A3B8' }}>
            {s.phone || 'Mobile optional / not set'}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-neutral-500)' }}>
            Shift: {s.defaultArrivingTime || '09:00'}–{s.defaultLeavingTime || '17:00'} • Joined: {s.joiningDate ? new Date(`${s.joiningDate}T00:00:00`).toLocaleDateString('en-IN') : '—'}
          </div>
        </div>
      ),
    },
    {
      header: 'Monthly Salary',
      align: 'right',
      accessor: (s) => (
        <span style={{ fontWeight: 800, fontSize: '13.5px' }}>
          ₹{(s.monthlySalary || 0).toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      header: `Attendance (${currentMonth})`,
      align: 'center',
      accessor: (s) => {
        const sum = getMonthAttendanceSummary(s.id, currentMonth);
        return (
          <div style={{ display: 'inline-flex', gap: '4px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <Badge variant="success" size="sm">{sum.present} P</Badge>
            {sum.halfDay > 0 && <Badge variant="warning" size="sm">{sum.halfDay} HD</Badge>}
            {sum.absent > 0 && <Badge variant="danger" size="sm">{sum.absent} A</Badge>}
          </div>
        );
      },
    },
    {
      header: 'Status',
      align: 'center',
      accessor: (s) => (
        <Badge variant={s.status === 'Active' ? 'success' : 'secondary'} size="sm">
          {s.status}
        </Badge>
      ),
    },
    {
      header: 'Actions',
      align: 'right',
      accessor: (s) => (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
          <Button
            variant="tertiary"
            size="sm"
            icon={<IndianRupee size={13} />}
            onClick={() => {
              setSalaryToEdit(null);
              setDefaultSalaryStaffId(s.id);
              setDefaultSalaryMonth(currentMonth);
              setIsSalaryModalOpen(true);
            }}
          >
            Pay Salary
          </Button>
          <Button
            variant="outlined"
            size="sm"
            icon={<Edit3 size={13} />}
            onClick={() => {
              setStaffToEdit(s);
              setIsStaffModalOpen(true);
            }}
          >
            Edit
          </Button>
          <Button
            variant="danger"
            size="sm"
            icon={<Trash2 size={13} />}
            onClick={() => handleDeleteStaff(s)}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  const salaryColumns: TableColumn<StaffSalaryPayment>[] = [
    {
      header: 'Staff Member & Installment',
      accessor: (s) => {
        const sum = getStaffMonthPaySummary(s.staffId, s.salaryMonth, s.baseSalary);
        const instIdx = Math.max(1, sum.entries.findIndex(e => e.id === s.id) + 1);
        const showInst = sum.entries.length > 1 || s.paidAmount < sum.expectedSalary;
        return (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 800, color: 'var(--color-neutral-900)' }}>{s.staffName}</span>
              {showInst && (
                <Badge variant="warning" size="sm">Installment #{instIdx}</Badge>
              )}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--color-neutral-500)' }}>Month: {s.salaryMonth}</div>
          </div>
        );
      },
    },
    {
      header: 'Paying Date',
      accessor: (s) => (
        <span style={{ fontWeight: 700, fontSize: '12.5px', color: 'var(--color-primary-800)' }}>
          {s.payingDate ? new Date(`${s.payingDate}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
        </span>
      ),
    },
    {
      header: 'Monthly Salary',
      align: 'right',
      accessor: (s) => {
        const sum = getStaffMonthPaySummary(s.staffId, s.salaryMonth, s.baseSalary);
        return (
          <div style={{ textAlign: 'right', fontSize: '12.5px', fontWeight: 700 }}>
            ₹{sum.expectedSalary.toLocaleString('en-IN')}
          </div>
        );
      },
    },
    {
      header: 'Paid / Balance',
      align: 'right',
      accessor: (s) => {
        const sum = getStaffMonthPaySummary(s.staffId, s.salaryMonth, s.baseSalary);
        return (
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontWeight: 800, fontSize: '13.5px', color: '#065F46' }}>
              ₹{s.paidAmount.toLocaleString('en-IN')} ({s.paymentMethod})
            </div>
            {sum.pending > 0 ? (
              <div style={{ fontSize: '11px', color: '#D97706', fontWeight: 700 }}>
                Month Pending: ₹{sum.pending.toLocaleString('en-IN')}
              </div>
            ) : sum.advance > 0 ? (
              <div style={{ fontSize: '11px', color: '#0369A1', fontWeight: 700 }}>
                Advance Paid: +₹{sum.advance.toLocaleString('en-IN')}
              </div>
            ) : (
              <div style={{ fontSize: '11px', color: '#16A34A', fontWeight: 700 }}>
                Full Month Settled
              </div>
            )}
          </div>
        );
      },
    },
    {
      header: 'Status',
      align: 'center',
      accessor: (s) => {
        const sum = getStaffMonthPaySummary(s.staffId, s.salaryMonth, s.baseSalary);
        if (sum.advance > 0) {
          return <Badge variant="primary" size="sm">Advance Paid</Badge>;
        }
        if (sum.pending > 0) {
          return <Badge variant="warning" size="sm">Installment / Pending</Badge>;
        }
        return <Badge variant="success" size="sm">Paid</Badge>;
      },
    },
    {
      header: 'Actions',
      align: 'right',
      accessor: (s) => {
        const sum = getStaffMonthPaySummary(s.staffId, s.salaryMonth, s.baseSalary);
        return (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
            {sum.pending > 0 && (
              <Button
                variant="primary"
                size="sm"
                icon={<CheckCircle2 size={13} />}
                onClick={() => {
                  setSalaryToEdit(null);
                  setDefaultSalaryStaffId(s.staffId);
                  setDefaultSalaryMonth(s.salaryMonth);
                  setIsSalaryModalOpen(true);
                }}
              >
                Pay Rem (₹{sum.pending.toLocaleString('en-IN')})
              </Button>
            )}
            <Button
              variant="outlined"
              size="sm"
              icon={<Edit3 size={13} />}
              onClick={() => {
                setSalaryToEdit(s);
                setIsSalaryModalOpen(true);
              }}
            >
              Edit
            </Button>
            <Button
              variant="danger"
              size="sm"
              icon={<Trash2 size={13} />}
              onClick={() => handleDeleteSalary(s)}
            >
              Delete
            </Button>
          </div>
        );
      },
    },
  ];

  const todayAttCount = attendanceList.filter(a => a.date === attendanceDate && a.status === 'Present').length;

  return (
    <>
      <Header
        title="Staff Management, Attendance & Salaries"
        subtitle="Manage showroom staff, daily arriving/leaving times, attendance register & monthly salary payouts"
        quickActionLabel={activeTab === 'salary' ? 'Pay Salary' : 'Add Staff'}
        onQuickAction={() => {
          if (activeTab === 'salary') {
            setSalaryToEdit(null);
            setDefaultSalaryStaffId(staffList[0]?.id);
            setDefaultSalaryMonth(salaryMonthFilter);
            setIsSalaryModalOpen(true);
          } else {
            setStaffToEdit(null);
            setIsStaffModalOpen(true);
          }
        }}
        onSearch={setSearchQuery}
      />

      {/* Tabs */}
      <div style={{ padding: '16px 28px 0 28px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setActiveTab('directory')}
          style={{
            padding: '8px 20px',
            borderRadius: '9999px',
            border: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '13px',
            backgroundColor: activeTab === 'directory' ? 'var(--color-primary-800)' : '#FFFFFF',
            color: activeTab === 'directory' ? '#FFFFFF' : 'var(--color-neutral-700)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <Users size={15} />
          <span>Staff Directory ({staffList.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('attendance')}
          style={{
            padding: '8px 20px',
            borderRadius: '9999px',
            border: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '13px',
            backgroundColor: activeTab === 'attendance' ? 'var(--color-primary-800)' : '#FFFFFF',
            color: activeTab === 'attendance' ? '#FFFFFF' : 'var(--color-neutral-700)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <Clock size={15} />
          <span>Daily Attendance &amp; Timings ({todayAttCount}/{staffList.filter(s => s.status === 'Active').length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('salary')}
          style={{
            padding: '8px 20px',
            borderRadius: '9999px',
            border: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '13px',
            backgroundColor: activeTab === 'salary' ? 'var(--color-primary-800)' : '#FFFFFF',
            color: activeTab === 'salary' ? '#FFFFFF' : 'var(--color-neutral-700)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <IndianRupee size={15} />
          <span>Salary &amp; Paying Dates ({salaryList.length})</span>
        </button>
      </div>

      <div style={{ padding: '20px 28px 36px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        {activeTab === 'directory' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
              <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #064D3D', borderRadius: '10px', padding: '14px 16px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>ACTIVE STAFF</div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: '#064D3D', marginTop: '4px' }}>
                  {staffList.filter(s => s.status === 'Active').length} / {staffList.length}
                </div>
              </div>
              <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #0369A1', borderRadius: '10px', padding: '14px 16px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>MONTHLY PAYROLL ESTIMATE</div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: '#0369A1', marginTop: '4px' }}>
                  ₹{totalBasePayroll.toLocaleString('en-IN')}
                </div>
              </div>
              <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #16A34A', borderRadius: '10px', padding: '14px 16px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>PRESENT TODAY ({attendanceDate})</div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: '#16A34A', marginTop: '4px' }}>
                  {todayAttCount}
                </div>
              </div>
            </div>

            <Table
              columns={staffColumns}
              data={filteredStaff}
              keyExtractor={(s) => s.id}
              emptyMessage="No staff members added yet. Click 'Add Staff' to get started."
            />
          </>
        )}

        {activeTab === 'attendance' && (
          <>
            {attFeedback && (
              <div style={{
                padding: '10px 14px',
                borderRadius: '10px',
                backgroundColor: '#ECFDF5',
                border: '1px solid #6EE7B7',
                color: '#065F46',
                fontSize: '12.5px',
                fontWeight: 700,
              }}>
                {attFeedback}
              </div>
            )}

            <div style={{
              backgroundColor: '#FFFFFF',
              border: '1px solid var(--color-neutral-300)',
              borderRadius: 'var(--radius-lg)',
              padding: '14px 18px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <Calendar size={16} color="#064D3D" />
                <span style={{ fontSize: '13px', fontWeight: 800, color: '#0F172A' }}>Attendance Date:</span>
                <input
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: '1.5px solid #CBD5E1',
                    fontSize: '13px',
                    fontWeight: 700,
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <Button
                  variant="outlined"
                  size="sm"
                  onClick={() => {
                    const next: Record<string, AttendanceDraft> = {};
                    staffList.forEach(st => {
                      next[st.id] = {
                        status: 'Present',
                        arrivingTime: st.defaultArrivingTime || '09:00',
                        leavingTime: st.defaultLeavingTime || '17:00',
                        notes: '',
                      };
                    });
                    setAttendanceDrafts(next);
                  }}
                >
                  Mark All Present (Default Shift)
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Save size={14} />}
                  isLoading={savingAttendance}
                  onClick={handleSaveAllAttendance}
                  disabled={staffList.filter(s => s.status === 'Active').length === 0}
                >
                  Save All Attendance
                </Button>
              </div>
            </div>

            <div style={{
              border: '1px solid #CBD5E1',
              borderRadius: '12px',
              overflowX: 'auto',
              backgroundColor: '#FFFFFF',
            }}>
              <table style={{ width: '100%', minWidth: '860px', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ backgroundColor: '#E2ECE6', borderBottom: '2px solid #064D3D' }}>
                    <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11.5px', fontWeight: 800 }}>Staff Member</th>
                    <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11.5px', fontWeight: 800 }}>Attendance Status</th>
                    <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11.5px', fontWeight: 800 }}>Arriving Time</th>
                    <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11.5px', fontWeight: 800 }}>Leaving Time</th>
                    <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11.5px', fontWeight: 800 }}>Notes</th>
                    <th style={{ padding: '10px 12px', textAlign: 'center', fontSize: '11.5px', fontWeight: 800 }}>Saved?</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right', fontSize: '11.5px', fontWeight: 800 }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStaff.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ padding: '30px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
                        No staff members found. Add staff in the Staff Directory tab first.
                      </td>
                    </tr>
                  ) : (
                    filteredStaff.map((st, idx) => {
                      const d = attendanceDrafts[st.id] || {
                        status: 'Present',
                        arrivingTime: st.defaultArrivingTime || '09:00',
                        leavingTime: st.defaultLeavingTime || '17:00',
                        notes: '',
                      };
                      const savedRow = attendanceList.find(a => a.staffId === st.id && a.date === attendanceDate);
                      const isOff = d.status === 'Absent' || d.status === 'Leave';
                      return (
                        <tr key={st.id} style={{ borderBottom: '1px solid #E2E8F0', backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                          <td style={{ padding: '10px 12px' }}>
                            <div style={{ fontWeight: 800, fontSize: '13px' }}>{st.name}</div>
                            <div style={{ fontSize: '11px', color: '#64748B' }}>
                              {st.role} • Shift: {st.defaultArrivingTime || '09:00'}–{st.defaultLeavingTime || '17:00'}
                            </div>
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            <select
                              value={d.status}
                              onChange={(e) => handleDraftChange(st.id, { status: e.target.value as AttendanceStatus })}
                              style={{
                                padding: '6px 10px',
                                borderRadius: '8px',
                                border: '1px solid #CBD5E1',
                                fontSize: '12.5px',
                                fontWeight: 700,
                                backgroundColor: '#FFFFFF',
                              }}
                            >
                              <option value="Present">Present</option>
                              <option value="Half-Day">Half-Day</option>
                              <option value="Absent">Absent</option>
                              <option value="Leave">Leave</option>
                            </select>
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            <input
                              type="time"
                              disabled={isOff}
                              value={isOff ? '' : d.arrivingTime}
                              onChange={(e) => handleDraftChange(st.id, { arrivingTime: e.target.value })}
                              style={{
                                padding: '5px 8px',
                                borderRadius: '8px',
                                border: '1px solid #CBD5E1',
                                fontSize: '12.5px',
                                opacity: isOff ? 0.45 : 1,
                              }}
                            />
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            <input
                              type="time"
                              disabled={isOff}
                              value={isOff ? '' : d.leavingTime}
                              onChange={(e) => handleDraftChange(st.id, { leavingTime: e.target.value })}
                              style={{
                                padding: '5px 8px',
                                borderRadius: '8px',
                                border: '1px solid #CBD5E1',
                                fontSize: '12.5px',
                                opacity: isOff ? 0.45 : 1,
                              }}
                            />
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            <input
                              type="text"
                              placeholder="Optional note..."
                              value={d.notes}
                              onChange={(e) => handleDraftChange(st.id, { notes: e.target.value })}
                              style={{
                                width: '100%',
                                padding: '6px 8px',
                                borderRadius: '8px',
                                border: '1px solid #CBD5E1',
                                fontSize: '12px',
                              }}
                            />
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                            {savedRow ? (
                              <Badge variant="success" size="sm">Saved</Badge>
                            ) : (
                              <Badge variant="secondary" size="sm">Unsaved</Badge>
                            )}
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleSaveSingleAttendance(st)}
                              isLoading={savingAttendance}
                            >
                              Save
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Monthly Attendance Record Summary & Logs */}
            <div style={{
              border: '1px solid #CBD5E1',
              borderRadius: '12px',
              overflowX: 'auto',
              backgroundColor: '#FFFFFF',
            }}>
              <div style={{
                padding: '12px 16px',
                backgroundColor: '#F1F5F9',
                borderBottom: '1px solid #CBD5E1',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
              }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '13.5px', color: '#0F172A' }}>
                    Monthly Attendance Record ({attendanceRecordMonth})
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#64748B' }}>
                    View total Present, Half-Day, Absent &amp; Leave counts per staff and full daily log for the selected month
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    type="month"
                    value={attendanceRecordMonth}
                    onChange={(e) => setAttendanceRecordMonth(e.target.value)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '8px',
                      border: '1.5px solid #CBD5E1',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      backgroundColor: '#FFFFFF',
                    }}
                  />
                  <select
                    value={attendanceRecordStaffId}
                    onChange={(e) => setAttendanceRecordStaffId(e.target.value)}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '8px',
                      border: '1.5px solid #CBD5E1',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      backgroundColor: '#FFFFFF',
                    }}
                  >
                    <option value="ALL">All Staff ({staffList.length})</option>
                    {staffList.map(st => (
                      <option key={st.id} value={st.id}>{st.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Per-Staff Monthly Summary */}
              {staffList.length > 0 && (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #CBD5E1' }}>
                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>Staff Member</th>
                      <th style={{ padding: '8px 12px', textAlign: 'center' }}>Fixed Shift</th>
                      <th style={{ padding: '8px 12px', textAlign: 'center', color: '#16A34A' }}>Present</th>
                      <th style={{ padding: '8px 12px', textAlign: 'center', color: '#D97706' }}>Half-Day</th>
                      <th style={{ padding: '8px 12px', textAlign: 'center', color: '#DC2626' }}>Absent</th>
                      <th style={{ padding: '8px 12px', textAlign: 'center', color: '#0369A1' }}>Leave</th>
                      <th style={{ padding: '8px 12px', textAlign: 'center' }}>Total Marked</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffList
                      .filter(st => attendanceRecordStaffId === 'ALL' || st.id === attendanceRecordStaffId)
                      .map(st => {
                        const mSum = getMonthAttendanceSummary(st.id, attendanceRecordMonth);
                        const totalMarked = mSum.present + mSum.halfDay + mSum.absent + mSum.leave;
                        return (
                          <tr key={st.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                            <td style={{ padding: '8px 12px', fontWeight: 700 }}>{st.name}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'center', fontFamily: 'monospace', fontSize: '11.5px', color: '#475569' }}>
                              {st.defaultArrivingTime || '09:00'}–{st.defaultLeavingTime || '17:00'}
                            </td>
                            <td style={{ padding: '8px 12px', textAlign: 'center', fontWeight: 800, color: '#16A34A' }}>{mSum.present}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'center', fontWeight: 800, color: '#D97706' }}>{mSum.halfDay}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'center', fontWeight: 800, color: '#DC2626' }}>{mSum.absent}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'center', fontWeight: 800, color: '#0369A1' }}>{mSum.leave}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'center', fontWeight: 700 }}>{totalMarked} days</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              )}

              {/* Daily Log for Selected Month & Staff */}
              {(() => {
                const monthLogs = attendanceList
                  .filter(a => a.date.startsWith(attendanceRecordMonth) && (attendanceRecordStaffId === 'ALL' || a.staffId === attendanceRecordStaffId))
                  .sort((a, b) => b.date.localeCompare(a.date));
                if (monthLogs.length === 0) {
                  return (
                    <div style={{ padding: '16px', textAlign: 'center', fontSize: '12.5px', color: '#64748B', borderTop: '1px solid #E2E8F0' }}>
                      No daily attendance logs marked for {attendanceRecordMonth}.
                    </div>
                  );
                }
                return (
                  <div style={{ borderTop: '2px solid #E2E8F0' }}>
                    <div style={{ padding: '8px 14px', backgroundColor: '#F8FAFC', fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                      Daily Logs in {attendanceRecordMonth} ({monthLogs.length} entries)
                    </div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #CBD5E1' }}>
                          <th style={{ padding: '8px 12px', textAlign: 'left' }}>Date</th>
                          <th style={{ padding: '8px 12px', textAlign: 'left' }}>Staff</th>
                          <th style={{ padding: '8px 12px', textAlign: 'center' }}>Status</th>
                          <th style={{ padding: '8px 12px', textAlign: 'center' }}>Arriving</th>
                          <th style={{ padding: '8px 12px', textAlign: 'center' }}>Leaving</th>
                          <th style={{ padding: '8px 12px', textAlign: 'left' }}>Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {monthLogs.map(a => (
                          <tr key={a.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                            <td style={{ padding: '7px 12px', fontWeight: 600 }}>{a.date}</td>
                            <td style={{ padding: '7px 12px', fontWeight: 700 }}>{a.staffName}</td>
                            <td style={{ padding: '7px 12px', textAlign: 'center' }}>
                              <Badge
                                variant={
                                  a.status === 'Present'
                                    ? 'success'
                                    : a.status === 'Half-Day'
                                    ? 'warning'
                                    : 'danger'
                                }
                                size="sm"
                              >
                                {a.status}
                              </Badge>
                            </td>
                            <td style={{ padding: '7px 12px', textAlign: 'center', fontFamily: 'monospace' }}>
                              {a.arrivingTime || '—'}
                            </td>
                            <td style={{ padding: '7px 12px', textAlign: 'center', fontFamily: 'monospace' }}>
                              {a.leavingTime || '—'}
                            </td>
                            <td style={{ padding: '7px 12px', color: '#64748B' }}>{a.notes || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          </>
        )}

        {activeTab === 'salary' && (
          <>
            <div style={{
              backgroundColor: '#FFFFFF',
              border: '1px solid var(--color-neutral-300)',
              borderRadius: 'var(--radius-lg)',
              padding: '14px 18px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '13px', fontWeight: 800 }}>Salary Month:</span>
                <input
                  type="month"
                  disabled={showAllSalaryMonths}
                  value={salaryMonthFilter}
                  onChange={(e) => setSalaryMonthFilter(e.target.value)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: '1.5px solid #CBD5E1',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    opacity: showAllSalaryMonths ? 0.5 : 1,
                  }}
                />
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={showAllSalaryMonths}
                    onChange={(e) => setShowAllSalaryMonths(e.target.checked)}
                  />
                  Show All Months
                </label>
              </div>

              <Button
                variant="primary"
                size="sm"
                icon={<Plus size={14} />}
                onClick={() => {
                  setSalaryToEdit(null);
                  setDefaultSalaryStaffId(staffList[0]?.id);
                  setDefaultSalaryMonth(salaryMonthFilter);
                  setIsSalaryModalOpen(true);
                }}
                disabled={staffList.length === 0}
              >
                Pay Salary
              </Button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px' }}>
              <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #0F172A', borderRadius: '10px', padding: '14px 16px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>EXPECTED SALARY (IN FILTER)</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#0F172A', marginTop: '4px' }}>
                  ₹{totalSalaryNetInFilter.toLocaleString('en-IN')}
                </div>
              </div>
              <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #16A34A', borderRadius: '10px', padding: '14px 16px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>TOTAL PAID</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#16A34A', marginTop: '4px' }}>
                  ₹{totalSalaryPaidInFilter.toLocaleString('en-IN')}
                </div>
              </div>
              <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #DC2626', borderRadius: '10px', padding: '14px 16px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>REMAINING PENDING</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#DC2626', marginTop: '4px' }}>
                  ₹{totalSalaryPendingInFilter.toLocaleString('en-IN')}
                </div>
              </div>
              <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #0369A1', borderRadius: '10px', padding: '14px 16px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>ADVANCE PAID</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#0369A1', marginTop: '4px' }}>
                  ₹{totalSalaryAdvanceInFilter.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {/* Complete Year Salary Matrix */}
            {staffList.length > 0 && (
              <div style={{
                border: '1px solid #CBD5E1',
                borderRadius: '12px',
                overflowX: 'auto',
                backgroundColor: '#FFFFFF',
              }}>
                <div style={{
                  padding: '12px 16px',
                  backgroundColor: '#F1F5F9',
                  borderBottom: '1px solid #CBD5E1',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '13.5px', color: '#0F172A' }}>
                      Complete Year Salary Overview ({salaryYear})
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#64748B' }}>
                      Click any month cell to pay salary, log an installment, or record advance payout
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Button variant="outlined" size="sm" onClick={() => setSalaryYear(y => y - 1)}>
                      ← {salaryYear - 1}
                    </Button>
                    <span style={{ fontWeight: 900, fontSize: '13.5px', padding: '0 6px', color: '#064D3D' }}>{salaryYear}</span>
                    <Button variant="outlined" size="sm" onClick={() => setSalaryYear(y => y + 1)}>
                      {salaryYear + 1} →
                    </Button>
                  </div>
                </div>

                <table style={{ width: '100%', minWidth: '1040px', borderCollapse: 'collapse', fontSize: '11.5px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#E2ECE6', borderBottom: '2px solid #064D3D' }}>
                      <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 800 }}>Staff Member</th>
                      {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((mLabel, mIdx) => (
                        <th key={mIdx} style={{ padding: '8px 6px', textAlign: 'center', fontWeight: 800 }}>
                          {mLabel}
                        </th>
                      ))}
                      <th style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 800 }}>Year Paid</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStaff.map((st, rIdx) => {
                      let yearTotalPaid = 0;
                      return (
                        <tr key={st.id} style={{ borderBottom: '1px solid #E2E8F0', backgroundColor: rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                          <td style={{ padding: '8px 10px', fontWeight: 800 }}>
                            <div>{st.name}</div>
                            <div style={{ fontSize: '10.5px', color: '#64748B', fontWeight: 600 }}>
                              ₹{st.monthlySalary.toLocaleString('en-IN')}/mo
                            </div>
                          </td>
                          {Array.from({ length: 12 }, (_, mIdx) => {
                            const ym = `${salaryYear}-${String(mIdx + 1).padStart(2, '0')}`;
                            const mSum = getStaffMonthPaySummary(st.id, ym, st.monthlySalary);
                            yearTotalPaid += mSum.totalPaid;

                            let bg = '#F8FAFC';
                            let fg = '#64748B';
                            let label = '—';
                            let subLabel = '';
                            if (mSum.totalPaid > 0) {
                              if (mSum.advance > 0) {
                                bg = '#E0F2FE';
                                fg = '#0369A1';
                                label = `₹${mSum.totalPaid.toLocaleString('en-IN')}`;
                                subLabel = `+₹${mSum.advance.toLocaleString('en-IN')} Adv`;
                              } else if (mSum.pending > 0) {
                                bg = '#FEF3C7';
                                fg = '#B45309';
                                label = `₹${mSum.totalPaid.toLocaleString('en-IN')}`;
                                subLabel = `Due ₹${mSum.pending.toLocaleString('en-IN')}`;
                              } else {
                                bg = '#DCFCE7';
                                fg = '#166534';
                                label = `₹${mSum.totalPaid.toLocaleString('en-IN')}`;
                                subLabel = 'Paid';
                              }
                            }
                            return (
                              <td key={ym} style={{ padding: '4px', textAlign: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSalaryToEdit(null);
                                    setDefaultSalaryStaffId(st.id);
                                    setDefaultSalaryMonth(ym);
                                    setIsSalaryModalOpen(true);
                                  }}
                                  title={`${st.name} • ${ym} (Click to pay/add installment)`}
                                  style={{
                                    width: '100%',
                                    padding: '5px 3px',
                                    borderRadius: '6px',
                                    border: '1px solid #CBD5E1',
                                    backgroundColor: bg,
                                    color: fg,
                                    cursor: 'pointer',
                                    fontWeight: 700,
                                    fontSize: '10.5px',
                                    lineHeight: 1.2,
                                  }}
                                >
                                  <div>{label}</div>
                                  {subLabel && <div style={{ fontSize: '9.5px', opacity: 0.9 }}>{subLabel}</div>}
                                </button>
                              </td>
                            );
                          })}
                          <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 900, color: '#064D3D' }}>
                            ₹{yearTotalPaid.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <Table
              columns={salaryColumns}
              data={filteredSalaries}
              keyExtractor={(s) => s.id}
              emptyMessage="No salary payouts recorded for this filter. Click 'Pay Salary' or any month cell above to log one."
            />
          </>
        )}
      </div>

      <StaffCrudModal
        isOpen={isStaffModalOpen}
        onClose={() => {
          setIsStaffModalOpen(false);
          setStaffToEdit(null);
        }}
        staffToEdit={staffToEdit}
        onSuccess={loadData}
      />

      <StaffSalaryModal
        isOpen={isSalaryModalOpen}
        onClose={() => {
          setIsSalaryModalOpen(false);
          setSalaryToEdit(null);
        }}
        staffList={staffList}
        existingSalaries={salaryList}
        defaultStaffId={defaultSalaryStaffId}
        defaultMonth={defaultSalaryMonth}
        salaryToEdit={salaryToEdit}
        onSuccess={loadData}
      />

      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        variant="danger"
        confirmText="Delete"
      />
    </>
  );
};

export default StaffManagement;
