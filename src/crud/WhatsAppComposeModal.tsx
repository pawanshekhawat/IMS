import React, { useState, useEffect } from 'react';
import { MessageCircle, BookmarkPlus, Trash2, Check, Send, Users } from 'lucide-react';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { dataService } from '../services/dataService';
import type { WhatsAppTemplate, WhatsAppTemplateCategory } from '../types';
import { openWhatsAppChat } from '../utils/whatsapp';

export interface WhatsAppRecipient {
  id: string;
  name: string;
  phone?: string;
}

interface WhatsAppComposeModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  recipients: WhatsAppRecipient[];
  initialMessage: string;
  templateCategory?: WhatsAppTemplateCategory;
  allowMultiSelect?: boolean;
}

export const WhatsAppComposeModal: React.FC<WhatsAppComposeModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  recipients,
  initialMessage,
  templateCategory = 'general',
  allowMultiSelect = false,
}) => {
  const [message, setMessage] = useState(initialMessage);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sentIds, setSentIds] = useState<string[]>([]);
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [newTemplateTitle, setNewTemplateTitle] = useState('');
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [savingTpl, setSavingTpl] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMessage(initialMessage);
    setSelectedIds(recipients.map(r => r.id));
    setSentIds([]);
    setShowSaveTemplate(false);
    setNewTemplateTitle('');
    setFeedback(null);

    dataService
      .getWhatsAppTemplates()
      .then(list => setTemplates(list))
      .catch(() => {});
  }, [isOpen, initialMessage, recipients]);

  const personalize = (raw: string, recipientName: string) =>
    raw.replace(/\{name\}/gi, recipientName || 'Partner');

  const activeRecipients = allowMultiSelect
    ? recipients.filter(r => selectedIds.includes(r.id))
    : recipients;

  const handleToggleRecipient = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleSendToRecipient = async (rec: WhatsAppRecipient) => {
    const finalMsg = personalize(message, rec.name);
    await openWhatsAppChat(rec.phone, finalMsg);
    setSentIds(prev => (prev.includes(rec.id) ? prev : [...prev, rec.id]));
  };

  const handleSendNext = async () => {
    const next = activeRecipients.find(r => !sentIds.includes(r.id)) || activeRecipients[0];
    if (!next) return;
    await handleSendToRecipient(next);
  };

  const handleSaveTemplate = async () => {
    const cleanTitle = newTemplateTitle.trim();
    if (!cleanTitle || !message.trim()) return;
    setSavingTpl(true);
    try {
      const saved = await dataService.createWhatsAppTemplate({
        title: cleanTitle,
        category: templateCategory,
        content: message,
      });
      setTemplates(prev => [saved, ...prev]);
      setNewTemplateTitle('');
      setShowSaveTemplate(false);
      setFeedback(`Template "${saved.title}" saved!`);
      setTimeout(() => setFeedback(null), 3000);
    } catch (err: any) {
      setFeedback(err?.message || 'Could not save template');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    try {
      await dataService.deleteWhatsAppTemplate(id);
      setTemplates(prev => prev.filter(t => t.id !== id));
    } catch {
      // ignore
    }
  };

  const isGroup = allowMultiSelect || recipients.length > 1;
  const remainingCount = activeRecipients.filter(r => !sentIds.includes(r.id)).length;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      maxWidth="700px"
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', flexWrap: 'wrap', gap: '10px' }}>
          <Button variant="outlined" onClick={onClose} type="button">
            Close
          </Button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {!isGroup && activeRecipients[0] ? (
              <Button
                variant="tertiary"
                icon={<Send size={15} />}
                onClick={() => handleSendToRecipient(activeRecipients[0])}
                disabled={!message.trim()}
                type="button"
                style={{ fontWeight: 800 }}
              >
                Send on WhatsApp
              </Button>
            ) : (
              <Button
                variant="tertiary"
                icon={<Send size={15} />}
                onClick={handleSendNext}
                disabled={activeRecipients.length === 0 || !message.trim()}
                type="button"
                style={{ fontWeight: 800 }}
              >
                {remainingCount > 0
                  ? `Send Next on WhatsApp (${remainingCount} left)`
                  : 'All Selected Sent (Send Again)'}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {feedback && (
          <div style={{
            padding: '8px 12px',
            borderRadius: '8px',
            backgroundColor: '#ECFDF5',
            border: '1px solid #6EE7B7',
            color: '#065F46',
            fontSize: '12px',
            fontWeight: 700,
          }}>
            {feedback}
          </div>
        )}

        {/* Saved Templates Section */}
        <div style={{
          padding: '12px 14px',
          borderRadius: '10px',
          backgroundColor: '#F8FAFC',
          border: '1px solid #E2E8F0',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: 800, color: '#0F172A' }}>
              Saved Message Templates ({templates.length})
            </span>
            <button
              type="button"
              onClick={() => setShowSaveTemplate(v => !v)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 10px',
                borderRadius: '6px',
                border: '1px solid #064D3D',
                backgroundColor: '#ECFDF5',
                color: '#064D3D',
                fontSize: '11.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <BookmarkPlus size={13} /> Save Current as Template
            </button>
          </div>

          {showSaveTemplate && (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <div style={{ flex: 1 }}>
                <Input
                  placeholder="Template name (e.g. Diwali Offer / Stock Arrival)"
                  value={newTemplateTitle}
                  onChange={(e) => setNewTemplateTitle(e.target.value)}
                />
              </div>
              <Button variant="primary" size="sm" isLoading={savingTpl} onClick={handleSaveTemplate} type="button">
                Save
              </Button>
            </div>
          )}

          {templates.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {templates.map(tpl => (
                <div
                  key={tpl.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 9px',
                    borderRadius: '9999px',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    fontSize: '11.5px',
                    fontWeight: 700,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setMessage(tpl.content)}
                    style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#064D3D', fontWeight: 700, padding: 0 }}
                    title="Load this template"
                  >
                    {tpl.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTemplate(tpl.id)}
                    style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#DC2626', padding: 0, display: 'inline-flex' }}
                    title="Delete template"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Editable Message Box */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F172A' }}>
              Editable WhatsApp Message
            </label>
            {isGroup && (
              <span style={{ fontSize: '11px', color: '#64748B' }}>
                Tip: Use <code>{'{name}'}</code> to auto-insert each electrician&apos;s name
              </span>
            )}
          </div>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={7}
            style={{
              width: '100%',
              padding: '12px',
              borderRadius: '10px',
              border: '1.5px solid #CBD5E1',
              fontFamily: 'inherit',
              fontSize: '13px',
              lineHeight: 1.5,
              resize: 'vertical',
              outline: 'none',
            }}
          />
        </div>

        {/* Recipients Selection & Quick Send Queue (for Group / Multi-Electrician) */}
        {isGroup && (
          <div style={{
            border: '1px solid #CBD5E1',
            borderRadius: '10px',
            overflow: 'hidden',
            backgroundColor: '#FFFFFF',
          }}>
            <div style={{
              padding: '9px 12px',
              backgroundColor: '#F1F5F9',
              borderBottom: '1px solid #CBD5E1',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
            }}>
              <span style={{ fontSize: '12px', fontWeight: 800, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Users size={14} /> Recipients ({selectedIds.length} / {recipients.length} selected)
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setSelectedIds(recipients.map(r => r.id))}
                  style={{ border: 'none', background: 'none', fontSize: '11.5px', fontWeight: 700, color: '#064D3D', cursor: 'pointer' }}
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  style={{ border: 'none', background: 'none', fontSize: '11.5px', fontWeight: 700, color: '#64748B', cursor: 'pointer' }}
                >
                  Clear
                </button>
              </div>
            </div>

            <div style={{ maxHeight: '190px', overflowY: 'auto' }}>
              {recipients.map(r => {
                const isSelected = selectedIds.includes(r.id);
                const isSent = sentIds.includes(r.id);
                return (
                  <div
                    key={r.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 12px',
                      borderBottom: '1px solid #F1F5F9',
                      backgroundColor: isSent ? '#F0FDF4' : '#FFFFFF',
                    }}
                  >
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '12.5px', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleRecipient(r.id)}
                      />
                      <span>{r.name}</span>
                      <span style={{ fontSize: '11px', color: '#64748B' }}>({r.phone || 'No mobile'})</span>
                    </label>

                    <button
                      type="button"
                      disabled={!r.phone || !message.trim()}
                      onClick={() => handleSendToRecipient(r)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        border: '1px solid',
                        borderColor: isSent ? '#16A34A' : '#064D3D',
                        backgroundColor: isSent ? '#DCFCE7' : '#ECFDF5',
                        color: isSent ? '#15803D' : '#064D3D',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: r.phone ? 'pointer' : 'not-allowed',
                        opacity: r.phone ? 1 : 0.5,
                      }}
                    >
                      {isSent ? <Check size={12} /> : <MessageCircle size={12} />}
                      {isSent ? 'Opened' : 'Send'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
