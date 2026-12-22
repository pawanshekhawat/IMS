import React, { useState, useEffect } from 'react';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Button } from '../components/ui/Button';
import type { PaymentMethod, PaymentStatus, StaffMember, StaffSalaryPayment } from '../types';
import { dataService } from '../services/dataService';

interface StaffSalaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  staffList: StaffMember[];
  existingSalaries: StaffSalaryPayment[];
  defaultStaffId?: string;
  defaultMonth?: string;
  salaryToEdit?: StaffSalaryPayment | null;
}

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'UPI', 'Card', 'Split (Cash + UPI)'];

export const StaffSalaryModal: React.FC<StaffSalaryModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  staffList,
  existingSalaries,
  defaultStaffId,
  defaultMonth,
  salaryToEdit = null,
}) => {
  const [staffId, setStaffId] = useState('');
  const [salaryMonth, setSalaryMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [amountInput, setAmountInput] = useState<string>('0');
  const [payingDate, setPayingDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const selectedStaff = staffList.find(s => s.id === staffId) || null;
  const monthlySalary = selectedStaff?.monthlySalary || 0;

  // Prior payments for the same staff + month (excluding the row currently being edited)
  const priorPayments = existingSalaries.filter(
    s => s.staffId === staffId && s.salaryMonth === salaryMonth && s.id !== salaryToEdit?.id
  );
  const previouslyPaid = priorPayments.reduce((sum, p) => sum + (p.paidAmount || 0), 0);

  useEffect(() => {
    if (!isOpen) return;
    if (salaryToEdit) {
      setStaffId(salaryToEdit.staffId);
      setSalaryMonth(salaryToEdit.salaryMonth);
      setAmountInput(String(salaryToEdit.paidAmount));
      setPayingDate(salaryToEdit.payingDate);
      setPaymentMethod(salaryToEdit.paymentMethod);
      setNotes(salaryToEdit.notes || '');
    } else {
      const target = staffList.find(s => s.id === (defaultStaffId || staffList[0]?.id)) || staffList[0];
      const targetMonth = defaultMonth || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
      setStaffId(target?.id || '');
      setSalaryMonth(targetMonth);
      const alreadyPaid = existingSalaries
        .filter(s => s.staffId === target?.id && s.salaryMonth === targetMonth)
        .reduce((sum, p) => sum + (p.paidAmount || 0), 0);
      const remaining = Math.max(0, (target?.monthlySalary || 0) - alreadyPaid);
      setAmountInput(String(remaining > 0 ? remaining : (target?.monthlySalary || 0)));
      setPayingDate(new Date().toISOString().split('T')[0]);
      setPaymentMethod('Cash');
      setNotes('');
    }
    setError('');
  }, [isOpen, salaryToEdit, defaultStaffId, defaultMonth, staffList, existingSalaries]);

  const handleStaffOrMonthChange = (nextStaffId: string, nextMonth: string) => {
    setStaffId(nextStaffId);
    setSalaryMonth(nextMonth);
    if (!salaryToEdit) {
      const target = staffList.find(s => s.id === nextStaffId);
      const alreadyPaid = existingSalaries
        .filter(s => s.staffId === nextStaffId && s.salaryMonth === nextMonth)
        .reduce((sum, p) => sum + (p.paidAmount || 0), 0);
      const remaining = Math.max(0, (target?.monthlySalary || 0) - alreadyPaid);
      setAmountInput(String(remaining > 0 ? remaining : (target?.monthlySalary || 0)));
    }
  };

  const payingNow = Math.max(0, Number(amountInput) || 0);
  const cumulativePaid = previouslyPaid + payingNow;
  const remainingPending = Math.max(0, monthlySalary - cumulativePaid);
  const advancePaid = Math.max(0, cumulativePaid - monthlySalary);
  const isInstallment = cumulativePaid < monthlySalary || priorPayments.length > 0;
  const installmentNumber = priorPayments.length + 1;

  const calculatedStatus: PaymentStatus =
    cumulativePaid >= monthlySalary ? 'Paid' : cumulativePaid > 0 ? 'Partial' : 'Pending';

  const handleSave = async () => {
    if (!selectedStaff) {
      setError('Please select a staff member.');
      return;
    }
    if (payingNow <= 0) {
      setError('Please enter an amount greater than ₹0.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const payload = {
        staffId: selectedStaff.id,
        staffName: selectedStaff.name,
        salaryMonth,
        baseSalary: monthlySalary,
        bonusOrDeduction: advancePaid > 0 ? advancePaid : 0,
        netAmount: monthlySalary,
        paidAmount: payingNow,
        payingDate: payingDate || new Date().toISOString().split('T')[0],
        paymentMethod,
        status: calculatedStatus,
        notes: notes.trim() || undefined,
      };

      if (salaryToEdit) {
        await dataService.updateStaffSalary(salaryToEdit.id, payload);
      } else {
        await dataService.createStaffSalary(payload);
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save salary payment');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={salaryToEdit ? `Edit Salary Payment • ${salaryToEdit.staffName}` : 'Pay Staff Salary'}
      subtitle="Enter any amount — partial payments track as installments with remaining due; extra tracks as Advance Paid"
      maxWidth="620px"
      footer={
        <>
          <Button variant="outlined" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave} isLoading={loading} type="button">
            {salaryToEdit ? 'Save Changes' : `Pay ₹${payingNow.toLocaleString('en-IN')}`}
          </Button>
        </>
      }
    >
      {error && (
        <div style={{
          padding: '10px 14px',
          borderRadius: 'var(--radius-md)',
          backgroundColor: 'var(--color-danger-bg)',
          color: 'var(--color-danger)',
          fontSize: '13px',
          fontWeight: 600,
        }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '12px' }}>
          <Select
            label="Staff Member *"
            value={staffId}
            onChange={(e) => handleStaffOrMonthChange(e.target.value, salaryMonth)}
            options={staffList.map(s => ({ value: s.id, label: `${s.name} (₹${s.monthlySalary.toLocaleString('en-IN')}/mo)` }))}
          />
          <Input
            label="For Month *"
            type="month"
            value={salaryMonth}
            onChange={(e) => handleStaffOrMonthChange(staffId, e.target.value)}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
          <Input
            label="Amount Paying Now (₹) *"
            type="number"
            min="0"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
          />
          <Input
            label="Paying Date *"
            type="date"
            value={payingDate}
            onChange={(e) => setPayingDate(e.target.value)}
          />
          <Select
            label="Payment Mode"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            options={PAYMENT_METHODS.map(m => ({ value: m, label: m }))}
          />
        </div>

        {/* Live Salary, Installment, Pending & Advance Breakdown */}
        <div style={{
          padding: '12px 14px',
          borderRadius: '10px',
          backgroundColor: advancePaid > 0 ? '#EFF6FF' : remainingPending > 0 ? '#FFFBEB' : '#ECFDF5',
          border: `1px solid ${advancePaid > 0 ? '#93C5FD' : remainingPending > 0 ? '#FCD34D' : '#6EE7B7'}`,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '10px',
          fontSize: '12px',
        }}>
          <div>
            <div style={{ color: '#64748B', fontWeight: 700 }}>MONTHLY SALARY</div>
            <strong style={{ fontSize: '14px', color: '#0F172A' }}>₹{monthlySalary.toLocaleString('en-IN')}</strong>
          </div>
          <div>
            <div style={{ color: '#64748B', fontWeight: 700 }}>PREVIOUSLY PAID</div>
            <strong style={{ fontSize: '14px', color: '#334155' }}>₹{previouslyPaid.toLocaleString('en-IN')}</strong>
          </div>
          <div>
            <div style={{ color: '#64748B', fontWeight: 700 }}>TOTAL AFTER PAY</div>
            <strong style={{ fontSize: '14px', color: '#064D3D' }}>₹{cumulativePaid.toLocaleString('en-IN')}</strong>
          </div>
          <div>
            {advancePaid > 0 ? (
              <>
                <div style={{ color: '#1D4ED8', fontWeight: 800 }}>ADVANCE PAID</div>
                <strong style={{ fontSize: '14px', color: '#1D4ED8' }}>+₹{advancePaid.toLocaleString('en-IN')}</strong>
              </>
            ) : remainingPending > 0 ? (
              <>
                <div style={{ color: '#B45309', fontWeight: 800 }}>
                  {isInstallment ? `INSTALLMENT #${installmentNumber} • PENDING` : 'PENDING'}
                </div>
                <strong style={{ fontSize: '14px', color: '#DC2626' }}>₹{remainingPending.toLocaleString('en-IN')}</strong>
              </>
            ) : (
              <>
                <div style={{ color: '#15803D', fontWeight: 800 }}>
                  {priorPayments.length > 0 ? `INSTALLMENT #${installmentNumber} • SETTLED` : 'PAID IN FULL'}
                </div>
                <strong style={{ fontSize: '14px', color: '#15803D' }}>₹0 Due</strong>
              </>
            )}
          </div>
        </div>

        <Input
          label="Notes / Installment Remark (Optional)"
          placeholder="e.g. Advance before month end / 1st installment"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
    </Modal>
  );
};
