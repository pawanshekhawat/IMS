import React, { useState, useEffect } from 'react';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Button } from '../components/ui/Button';
import type { StaffMember } from '../types';
import { dataService } from '../services/dataService';

interface StaffCrudModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  staffToEdit?: StaffMember | null;
}

export const StaffCrudModal: React.FC<StaffCrudModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  staffToEdit = null,
}) => {
  const [name, setName] = useState('');
  const [role, setRole] = useState('Showroom Sales');
  const [phone, setPhone] = useState('');
  const [monthlySalary, setMonthlySalary] = useState(15000);
  const [defaultArrivingTime, setDefaultArrivingTime] = useState('09:00');
  const [defaultLeavingTime, setDefaultLeavingTime] = useState('17:00');
  const [joiningDate, setJoiningDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (staffToEdit) {
      setName(staffToEdit.name || '');
      setRole(staffToEdit.role || 'Showroom Sales');
      setPhone(staffToEdit.phone || '');
      setMonthlySalary(staffToEdit.monthlySalary || 0);
      setDefaultArrivingTime(staffToEdit.defaultArrivingTime || '09:00');
      setDefaultLeavingTime(staffToEdit.defaultLeavingTime || '17:00');
      setJoiningDate(staffToEdit.joiningDate || new Date().toISOString().split('T')[0]);
      setStatus(staffToEdit.status || 'Active');
      setAddress(staffToEdit.address || '');
      setNotes(staffToEdit.notes || '');
    } else {
      setName('');
      setRole('Showroom Sales');
      setPhone('');
      setMonthlySalary(15000);
      setDefaultArrivingTime('09:00');
      setDefaultLeavingTime('17:00');
      setJoiningDate(new Date().toISOString().split('T')[0]);
      setStatus('Active');
      setAddress('');
      setNotes('');
    }
    setError('');
  }, [isOpen, staffToEdit]);

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Staff name is required.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const payload = {
        name: name.trim(),
        role: role.trim() || 'Showroom Staff',
        phone: phone.trim() || undefined,
        monthlySalary: Math.max(0, Number(monthlySalary) || 0),
        defaultArrivingTime: defaultArrivingTime || '09:00',
        defaultLeavingTime: defaultLeavingTime || '17:00',
        joiningDate: joiningDate || new Date().toISOString().split('T')[0],
        status,
        address: address.trim() || undefined,
        notes: notes.trim() || undefined,
      };

      if (staffToEdit) {
        await dataService.updateStaffMember(staffToEdit.id, payload);
      } else {
        await dataService.createStaffMember(payload);
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save staff member');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={staffToEdit ? `Edit Staff • ${staffToEdit.name}` : 'Add Staff Member'}
      subtitle="Configure staff profile, role, default shift timing (9:00 AM – 5:00 PM), and monthly salary"
      maxWidth="640px"
      footer={
        <>
          <Button variant="outlined" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave} isLoading={loading} type="button">
            {staffToEdit ? 'Save Changes' : 'Add Staff'}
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
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '12px' }}>
          <Input
            label="Full Name *"
            placeholder="e.g. Rakesh Kumar"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Input
            label="Designation / Role"
            placeholder="e.g. Showroom Sales / Billing / Helper"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
          <Input
            label="Mobile Number (Optional)"
            placeholder="e.g. 9876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Input
            label="Monthly Salary (₹)"
            type="number"
            min="0"
            value={monthlySalary}
            onChange={(e) => setMonthlySalary(Number(e.target.value))}
          />
          <Input
            label="Joining Date"
            type="date"
            value={joiningDate}
            onChange={(e) => setJoiningDate(e.target.value)}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
          <Input
            label="Fixed Arriving Time"
            type="time"
            value={defaultArrivingTime}
            onChange={(e) => setDefaultArrivingTime(e.target.value)}
          />
          <Input
            label="Fixed Leaving Time"
            type="time"
            value={defaultLeavingTime}
            onChange={(e) => setDefaultLeavingTime(e.target.value)}
          />
          <Select
            label="Employment Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
            options={[
              { value: 'Active', label: 'Active' },
              { value: 'Inactive', label: 'Inactive / Left' },
            ]}
          />
        </div>

        <Input
          label="Address"
          placeholder="Residential address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />

        <Input
          label="Notes / Shift Details"
          placeholder="e.g. Morning shift"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
    </Modal>
  );
};
