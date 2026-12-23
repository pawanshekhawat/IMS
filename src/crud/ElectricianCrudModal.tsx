import React, { useState, useEffect } from 'react';
import { MessageCircle } from 'lucide-react';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import type { Electrician } from '../types';
import { dataService } from '../services/dataService';

interface ElectricianCrudModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (saved: Electrician, sendWelcome?: boolean) => void;
  electricianToEdit?: Electrician | null;
}

export const ElectricianCrudModal: React.FC<ElectricianCrudModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  electricianToEdit = null,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (electricianToEdit) {
      setName(electricianToEdit.name || '');
      setPhone(electricianToEdit.phone || '');
      setDob(electricianToEdit.dob || '');
      setArea(electricianToEdit.area || '');
      setAddress(electricianToEdit.address || '');
      setNotes(electricianToEdit.notes || '');
    } else {
      setName('');
      setPhone('');
      setDob('');
      setArea('');
      setAddress('');
      setNotes('');
    }
    setError('');
  }, [isOpen, electricianToEdit]);

  const handleSave = async (sendWelcome = false) => {
    if (!name.trim()) {
      setError('Electrician name is required.');
      return;
    }
    if (!phone.trim()) {
      setError('Mobile number is required.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        dob: dob || undefined,
        area: area.trim() || undefined,
        address: address.trim() || undefined,
        notes: notes.trim() || undefined,
      };

      const saved = electricianToEdit
        ? await dataService.updateElectrician(electricianToEdit.id, payload)
        : await dataService.createElectrician(payload);

      onSuccess(saved, sendWelcome);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save electrician');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={electricianToEdit ? `Edit Electrician • ${electricianToEdit.name}` : 'Add New Electrician'}
      subtitle="Store personal details, DOB, address, and send a welcome WhatsApp message"
      maxWidth="620px"
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', flexWrap: 'wrap', gap: '8px' }}>
          <Button variant="outlined" onClick={onClose} type="button">
            Cancel
          </Button>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Button
              variant="secondary"
              icon={<MessageCircle size={15} />}
              onClick={() => handleSave(true)}
              isLoading={loading}
              type="button"
            >
              {electricianToEdit ? 'Save & Send WhatsApp' : 'Save & Send Welcome'}
            </Button>
            <Button
              variant="primary"
              onClick={() => handleSave(false)}
              isLoading={loading}
              type="button"
            >
              {electricianToEdit ? 'Update Details' : 'Save Electrician'}
            </Button>
          </div>
        </div>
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
        <div className="responsive-two-col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <Input
            label="Electrician Full Name *"
            placeholder="e.g. Mahesh Sharma"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Input
            label="Mobile Number *"
            placeholder="e.g. 9876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
        </div>

        <div className="responsive-two-col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <Input
            label="Date of Birth (DOB)"
            type="date"
            value={dob}
            onChange={(e) => setDob(e.target.value)}
          />
          <Input
            label="Area / Work Zone"
            placeholder="e.g. Piprali Road, Sikar"
            value={area}
            onChange={(e) => setArea(e.target.value)}
          />
        </div>

        <Input
          label="Complete Residential Address"
          placeholder="House no., colony, city"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />

        <Input
          label="Notes / Experience / Remarks"
          placeholder="e.g. Handles commercial & bungalow wiring"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
    </Modal>
  );
};
