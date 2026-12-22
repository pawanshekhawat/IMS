import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import { Button } from '../ui/Button';
import type { Electrician } from '../../types';

interface ElectricianFormPrintProps {
  electricians: Electrician[];
}

export const ElectricianFormPrint: React.FC<ElectricianFormPrintProps> = ({ electricians }) => {
  const [selectedElecId, setSelectedElecId] = useState<string>('');
  const [rowCount, setRowCount] = useState<number>(12);

  const selectedElec = electricians.find(e => e.id === selectedElecId) || null;

  const storeProfile = (() => {
    try {
      const raw = localStorage.getItem('store_profile');
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return {
      name: 'GARHWAL LIGHTS',
      tagline: 'Architectural & Decorative Lighting Showroom',
      address: 'Shivam Heights, Ramlila Maidan, Tilak Nagar, Sikar, Rajasthan 332001',
      phone: '+91 98970 12345',
    };
  })();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Screen-Only Controls */}
      <div
        className="no-print"
        style={{
          backgroundColor: '#FFFFFF',
          border: '1px solid var(--color-neutral-300)',
          borderRadius: 'var(--radius-lg)',
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <div style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A' }}>
            Printable Electrician Site &amp; Requirement Form (1-Page A4)
          </div>
          <div style={{ fontSize: '12px', color: '#64748B' }}>
            Print blank A4 copies to hand out to electricians for writing personal details, site info &amp; lighting requirements.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <select
            value={selectedElecId}
            onChange={(e) => setSelectedElecId(e.target.value)}
            style={{
              padding: '7px 12px',
              borderRadius: '8px',
              border: '1px solid #CBD5E1',
              fontSize: '12.5px',
              fontWeight: 600,
              backgroundColor: '#F8FAFC',
            }}
          >
            <option value="">Blank Form (Recommended for Handout)</option>
            {electricians.map(e => (
              <option key={e.id} value={e.id}>
                Pre-fill: {e.name} ({e.phone})
              </option>
            ))}
          </select>

          <select
            value={rowCount}
            onChange={(e) => setRowCount(Number(e.target.value))}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid #CBD5E1',
              fontSize: '12.5px',
              fontWeight: 600,
              backgroundColor: '#F8FAFC',
            }}
          >
            <option value={10}>10 Requirement Rows</option>
            <option value={12}>12 Requirement Rows</option>
            <option value={14}>14 Requirement Rows</option>
          </select>

          <Button
            variant="tertiary"
            size="md"
            icon={<Printer size={16} />}
            onClick={() => window.print()}
            type="button"
          >
            Print Form (A4)
          </Button>
        </div>
      </div>

      {/* Strictly 1-Page Printable A4 Form */}
      <div className="printable-area print-single-page" style={{ maxWidth: '820px', margin: '0 auto', width: '100%' }}>
        <div
          className="print-paper-sheet"
          style={{
            backgroundColor: '#FFFFFF',
            border: '1.5px solid #064D3D',
            borderRadius: '10px',
            padding: '18px 22px',
            color: '#0F172A',
          }}
        >
          {/* Header */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '2px solid #064D3D',
            paddingBottom: '8px',
            marginBottom: '10px',
          }}>
            <div>
              <img
                src="/garhwal-lights-logo-landscape-trns.png"
                alt="Garhwal Lights"
                style={{ height: '54px', maxWidth: '220px', objectFit: 'contain', display: 'block', marginBottom: '2px' }}
              />
              <div style={{ fontSize: '10.5px', color: '#475569' }}>
                {storeProfile.address || 'Shivam Heights, Sikar, Rajasthan'} • Ph: {storeProfile.phone || '+91 98970 12345'}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{
                display: 'inline-block',
                backgroundColor: '#064D3D',
                color: '#FFFFFF',
                padding: '4px 10px',
                borderRadius: '4px',
                fontSize: '11.5px',
                fontWeight: 800,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
              }}>
                Electrician Site &amp; Requirement Form
              </div>
              <div style={{ fontSize: '11px', color: '#334155', marginTop: '6px', fontWeight: 600 }}>
                Date: _____ / _____ / 20____
              </div>
            </div>
          </div>

          {/* Section 1: Electrician Personal Details */}
          <div style={{
            border: '1px solid #94A3B8',
            borderRadius: '6px',
            padding: '8px 12px',
            marginBottom: '9px',
          }}>
            <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: '#064D3D', marginBottom: '6px', letterSpacing: '0.04em' }}>
              1. Electrician Personal Details
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr 0.9fr', gap: '10px', fontSize: '11.5px' }}>
              <div>
                <span style={{ fontWeight: 700, color: '#475569' }}>Name:</span>
                <div style={{ borderBottom: '1px solid #64748B', minHeight: '20px', paddingTop: '2px', fontWeight: 700 }}>
                  {selectedElec?.name || ''}
                </div>
              </div>
              <div>
                <span style={{ fontWeight: 700, color: '#475569' }}>Mobile No.:</span>
                <div style={{ borderBottom: '1px solid #64748B', minHeight: '20px', paddingTop: '2px', fontWeight: 700 }}>
                  {selectedElec?.phone || ''}
                </div>
              </div>
              <div>
                <span style={{ fontWeight: 700, color: '#475569' }}>Date of Birth (DOB):</span>
                <div style={{ borderBottom: '1px solid #64748B', minHeight: '20px', paddingTop: '2px', fontWeight: 700 }}>
                  {selectedElec?.dob || ''}
                </div>
              </div>
            </div>
            <div style={{ marginTop: '7px', fontSize: '11.5px' }}>
              <span style={{ fontWeight: 700, color: '#475569' }}>Complete Address / Area:</span>
              <div style={{ borderBottom: '1px solid #64748B', minHeight: '20px', paddingTop: '2px', fontWeight: 600 }}>
                {[selectedElec?.address, selectedElec?.area].filter(Boolean).join(' • ')}
              </div>
            </div>
          </div>

          {/* Section 2: Site & Client Details */}
          <div style={{
            border: '1px solid #94A3B8',
            borderRadius: '6px',
            padding: '8px 12px',
            marginBottom: '9px',
          }}>
            <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: '#064D3D', marginBottom: '6px', letterSpacing: '0.04em' }}>
              2. Site &amp; Client Information
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 0.9fr', gap: '10px', fontSize: '11.5px' }}>
              <div>
                <span style={{ fontWeight: 700, color: '#475569' }}>Site / Project Name:</span>
                <div style={{ borderBottom: '1px solid #64748B', minHeight: '20px' }} />
              </div>
              <div>
                <span style={{ fontWeight: 700, color: '#475569' }}>Client / Owner Name:</span>
                <div style={{ borderBottom: '1px solid #64748B', minHeight: '20px' }} />
              </div>
              <div>
                <span style={{ fontWeight: 700, color: '#475569' }}>Client Mobile No.:</span>
                <div style={{ borderBottom: '1px solid #64748B', minHeight: '20px' }} />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px', marginTop: '7px', fontSize: '11.5px' }}>
              <div>
                <span style={{ fontWeight: 700, color: '#475569' }}>Complete Site Address / Location:</span>
                <div style={{ borderBottom: '1px solid #64748B', minHeight: '20px' }} />
              </div>
              <div>
                <span style={{ fontWeight: 700, color: '#475569' }}>Material Required By Date:</span>
                <div style={{ borderBottom: '1px solid #64748B', minHeight: '20px' }} />
              </div>
            </div>
          </div>

          {/* Section 3: Site Material / Lighting Requirements Table */}
          <div style={{ marginBottom: '10px' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: '#064D3D', marginBottom: '5px', letterSpacing: '0.04em' }}>
              3. Site Material &amp; Lighting Requirements
            </div>
            <table className="print-items-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
              <thead>
                <tr style={{ backgroundColor: '#E2ECE6' }}>
                  <th style={{ border: '1px solid #64748B', padding: '5px 6px', width: '32px', textAlign: 'center' }}>Sr.</th>
                  <th style={{ border: '1px solid #64748B', padding: '5px 6px', textAlign: 'left' }}>Item / Product Description</th>
                  <th style={{ border: '1px solid #64748B', padding: '5px 6px', width: '140px', textAlign: 'left' }}>Watt / Color / Size</th>
                  <th style={{ border: '1px solid #64748B', padding: '5px 6px', width: '58px', textAlign: 'center' }}>Qty</th>
                  <th style={{ border: '1px solid #64748B', padding: '5px 6px', width: '68px', textAlign: 'center' }}>Confirmed</th>
                  <th style={{ border: '1px solid #64748B', padding: '5px 6px', width: '120px', textAlign: 'left' }}>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: rowCount }).map((_, idx) => (
                  <tr key={idx}>
                    <td style={{ border: '1px solid #94A3B8', padding: '4px 6px', textAlign: 'center', height: '23px', color: '#64748B' }}>
                      {idx + 1}
                    </td>
                    <td style={{ border: '1px solid #94A3B8', padding: '4px 6px' }} />
                    <td style={{ border: '1px solid #94A3B8', padding: '4px 6px' }} />
                    <td style={{ border: '1px solid #94A3B8', padding: '4px 6px' }} />
                    <td style={{ border: '1px solid #94A3B8', padding: '4px 6px', textAlign: 'center', color: '#94A3B8', fontSize: '10px' }}>
                      [ ] Yes
                    </td>
                    <td style={{ border: '1px solid #94A3B8', padding: '4px 6px' }} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Section 4: Electrician Signature Only */}
          <div className="print-avoid-break" style={{
            display: 'flex',
            justifyContent: 'flex-end',
            paddingTop: '10px',
            borderTop: '1.5px dashed #94A3B8',
            fontSize: '11.5px',
          }}>
            <div style={{ width: '210px', textAlign: 'center' }}>
              <div style={{ height: '30px', borderBottom: '1px solid #334155', marginBottom: '4px' }} />
              <strong>Electrician Signature</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
