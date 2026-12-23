import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import { Button } from '../ui/Button';
import type { Electrician } from '../../types';

interface ElectricianFormPrintProps {
  electricians: Electrician[];
}

export const ElectricianFormPrint: React.FC<ElectricianFormPrintProps> = ({ electricians }) => {
  const [selectedElecId, setSelectedElecId] = useState<string>('');
  const [meetingDate, setMeetingDate] = useState<string>('');

  const selectedElec = electricians.find(e => e.id === selectedElecId) || null;

  const storeProfile = (() => {
    try {
      const raw = localStorage.getItem('store_profile');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.address && (parsed.address.includes('Dehradun') || parsed.address.includes('Rajpur Road'))) {
          parsed.address = 'Shivam Heights, Ramlila Maidan, Tilak Nagar, Sikar, Rajasthan 332001';
        }
        return parsed;
      }
    } catch {
      // ignore
    }
    return {
      name: 'GARHWAL LIGHTS',
      tagline: 'Architectural & Decorative Lighting Showroom',
      address: 'Shivam Heights, Ramlila Maidan, Tilak Nagar, Sikar, Rajasthan 332001',
      gstin: '05AAACG1234F1Z8',
      phone: '+91 98970 12345',
    };
  })();

  const cleanStoreName =
    (storeProfile.name || 'GARHWAL LIGHTS')
      .replace(/\s*-\s*Retail\s*&\s*Showroom/gi, '')
      .replace(/\s*-\s*Retail\s*Showroom/gi, '')
      .replace(/\s*Retail\s*&\s*Showroom/gi, '')
      .replace(/\s*Retail\s*Showroom/gi, '')
      .trim() || 'GARHWAL LIGHTS';

  const formattedMeetingDate = meetingDate
    ? new Date(`${meetingDate}T00:00:00`).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : '_____ / _____ / 20____';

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
            Print blank A4 copies to hand out to electricians for writing personal details, sites, addresses &amp; requirements.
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

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#334155' }}>
            <span>Meeting Date:</span>
            <input
              type="date"
              value={meetingDate}
              onChange={(e) => setMeetingDate(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                fontSize: '12px',
                fontWeight: 600,
                backgroundColor: '#F8FAFC',
              }}
            />
          </label>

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
            padding: '16px 20px',
            color: '#0F172A',
          }}
        >
          {/* Centered Large Logo */}
          <div style={{ textAlign: 'center', marginBottom: '8px' }}>
            <img
              src="/garhwal-lights-logo-landscape-trns.png"
              alt="Garhwal Lights"
              style={{
                height: '86px',
                maxWidth: '330px',
                objectFit: 'contain',
                display: 'inline-block',
              }}
            />
          </div>

          {/* Below Logo: Showroom Info (Name, GST, Address) on Left & Meeting Date + M. No. on Right */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '14px',
            border: '1.5px solid #064D3D',
            borderRadius: '6px',
            padding: '9px 12px',
            marginBottom: '10px',
            backgroundColor: '#F8FAFC',
          }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '14px', fontWeight: 900, color: '#064D3D', letterSpacing: '0.03em', textTransform: 'uppercase' }}>
                {cleanStoreName}
              </div>
              <div style={{ fontSize: '11px', color: '#334155', marginTop: '2px', lineHeight: 1.35 }}>
                <strong>Address:</strong> {storeProfile.address || 'Shivam Heights, Ramlila Maidan, Tilak Nagar, Sikar, Rajasthan 332001'}
              </div>
              <div style={{ fontSize: '11px', color: '#334155', marginTop: '2px' }}>
                <strong>GSTIN:</strong> {storeProfile.gstin || '05AAACG1234F1Z8'}
              </div>
            </div>

            <div style={{ textAlign: 'right', flexShrink: 0, fontSize: '11.5px', lineHeight: 1.6 }}>
              <div style={{ fontWeight: 700, color: '#0F172A' }}>
                Meeting Date: <span style={{ fontWeight: 700 }}>{formattedMeetingDate}</span>
              </div>
              <div style={{ fontWeight: 700, color: '#334155' }}>
                M. No.: {storeProfile.phone || '+91 98970 12345'}
              </div>
            </div>
          </div>

          {/* Section 1: Electrician Personal Details (Kept as is) */}
          <div style={{
            border: '1px solid #94A3B8',
            borderRadius: '6px',
            padding: '8px 12px',
            marginBottom: '10px',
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

          {/* Section 2: Site & Client Requirements Table (10 Rows by Default) */}
          <div style={{ marginBottom: '10px' }}>
            <table className="print-items-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
              <thead>
                <tr style={{ backgroundColor: '#E2ECE6' }}>
                  <th style={{ border: '1px solid #475569', padding: '6px 6px', width: '36px', textAlign: 'center', fontWeight: 800 }}>Sr.</th>
                  <th style={{ border: '1px solid #475569', padding: '6px 8px', width: '25%', textAlign: 'left', fontWeight: 800 }}>Site &amp; Client Info.</th>
                  <th style={{ border: '1px solid #475569', padding: '6px 8px', width: '24%', textAlign: 'left', fontWeight: 800 }}>Address</th>
                  <th style={{ border: '1px solid #475569', padding: '6px 8px', width: '35%', textAlign: 'left', fontWeight: 800 }}>Req.</th>
                  <th style={{ border: '1px solid #475569', padding: '6px 8px', textAlign: 'center', fontWeight: 800 }}>Date</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 10 }).map((_, idx) => (
                  <tr key={idx}>
                    <td style={{ border: '1px solid #64748B', padding: '4px 6px', textAlign: 'center', height: '44px', color: '#475569', fontWeight: 700 }}>
                      {idx + 1}
                    </td>
                    <td style={{ border: '1px solid #64748B', padding: '4px 6px' }} />
                    <td style={{ border: '1px solid #64748B', padding: '4px 6px' }} />
                    <td style={{ border: '1px solid #64748B', padding: '4px 6px' }} />
                    <td style={{ border: '1px solid #64748B', padding: '4px 6px' }} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Signature */}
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
