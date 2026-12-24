import React, { useState, useEffect } from 'react';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Button } from '../components/ui/Button';
import type { ManagedSite, ManagedSiteStatus } from '../types';
import { dataService } from '../services/dataService';

interface ManagedSiteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  siteToEdit?: ManagedSite | null;
}

const STATUS_OPTIONS: { value: ManagedSiteStatus; label: string }[] = [
  { value: 'Upcoming', label: 'Upcoming' },
  { value: 'In Progress', label: 'In Progress' },
  { value: 'Completed', label: 'Completed' },
];

export const ManagedSiteModal: React.FC<ManagedSiteModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  siteToEdit = null,
}) => {
  const [siteName, setSiteName] = useState('');
  const [siteDate, setSiteDate] = useState('');
  const [siteAddress, setSiteAddress] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [electricianPhone, setElectricianPhone] = useState('');
  const [status, setStatus] = useState<ManagedSiteStatus>('Upcoming');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (siteToEdit) {
      setSiteName(siteToEdit.siteName || '');
      setSiteDate(siteToEdit.siteDate || new Date().toISOString().split('T')[0]);
      setSiteAddress(siteToEdit.siteAddress || '');
      setClientName(siteToEdit.clientName || '');
      setClientPhone(siteToEdit.clientPhone || '');
      setElectricianPhone(siteToEdit.electricianPhone || '');
      setStatus(siteToEdit.status || 'Upcoming');
      setNotes(siteToEdit.notes || '');
    } else {
      setSiteName('');
      setSiteDate(new Date().toISOString().split('T')[0]);
      setSiteAddress('');
      setClientName('');
      setClientPhone('');
      setElectricianPhone('');
      setStatus('Upcoming');
      setNotes('');
    }
    setError('');
  }, [isOpen, siteToEdit]);

  const handleSave = async () => {
    if (!siteName.trim()) {
      setError('Site name is required.');
      return;
    }
    if (!siteDate) {
      setError('Site date is required.');
      return;
    }
    if (!clientName.trim()) {
      setError('Client name is required.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const payload = {
        siteName: siteName.trim(),
        siteDate,
        siteAddress: siteAddress.trim() || undefined,
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim() || undefined,
        electricianPhone: electricianPhone.trim() || undefined,
        status,
        notes: notes.trim() || undefined,
      };

      if (siteToEdit) {
        await dataService.updateManagedSite(siteToEdit.id, payload);
      } else {
        await dataService.createManagedSite(payload);
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save site');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={siteToEdit ? `Edit Site • ${siteToEdit.siteName}` : 'Add New Site'}
      subtitle="Standalone site tracker with client contact, electrician mobile number, and nearest-date priority"
      maxWidth="620px"
      footer={
        <>
          <Button variant="outlined" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave} isLoading={loading} type="button">
            {siteToEdit ? 'Save Site Changes' : 'Add Site'}
          </Button>
        </>
      }
    >
      {error && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--color-danger-bg)',
            color: 'var(--color-danger)',
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div className="responsive-two-col" style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.9fr', gap: '12px' }}>
          <Input
            label="Site Name *"
            placeholder="e.g. Sharma Villa / Hotel Highway"
            value={siteName}
            onChange={(e) => setSiteName(e.target.value)}
            required
          />
          <Input
            label="Site Date *"
            type="date"
            value={siteDate}
            onChange={(e) => setSiteDate(e.target.value)}
            required
          />
        </div>

        <div className="responsive-two-col" style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.9fr', gap: '12px' }}>
          <Input
            label="Site Address / Location"
            placeholder="e.g. Piprali Road, Sikar"
            value={siteAddress}
            onChange={(e) => setSiteAddress(e.target.value)}
          />
          <Select
            label="Site Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as ManagedSiteStatus)}
            options={STATUS_OPTIONS}
          />
        </div>

        <div className="responsive-two-col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <Input
            label="Client Name *"
            placeholder="e.g. Rajesh Sharma"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            required
          />
          <Input
            label="Client Mobile / WhatsApp No."
            placeholder="e.g. 9876543210"
            value={clientPhone}
            onChange={(e) => setClientPhone(e.target.value)}
          />
        </div>

        <Input
          label="Electrician Mobile Number (Standalone — Not Connected)"
          placeholder="e.g. 9829012345 (number only, independent of Electricians list)"
          value={electricianPhone}
          onChange={(e) => setElectricianPhone(e.target.value)}
        />

        <Input
          label="Site Notes / Remarks"
          placeholder="e.g. COB lights & profile delivery, confirm before 11 AM"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
    </Modal>
  );
};
