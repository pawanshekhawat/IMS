import React, { useEffect, useState, useRef, useCallback } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { ArrowUpCircle, RefreshCw, CheckCircle2, X, Clock, Sparkles } from 'lucide-react';
import { updateService, type UpdateInfo } from '../../services/updateService';
import { Button } from '../ui/Button';

export const AutoUpdateManager: React.FC = () => {
  const [status, setStatus] = useState<'idle' | 'checking' | 'downloading' | 'ready' | 'postponed'>('idle');
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [countdown, setCountdown] = useState<number>(5);
  const [isDismissed, setIsDismissed] = useState<boolean>(false);

  const isBusyRef = useRef(false);
  const readyUpdateRef = useRef<UpdateInfo | null>(null);
  const postponedVersionRef = useRef<string | null>(null);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const statusRef = useRef<'idle' | 'checking' | 'downloading' | 'ready' | 'postponed'>('idle');

  const updateStatus = useCallback((next: 'idle' | 'checking' | 'downloading' | 'ready' | 'postponed') => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const clearCountdown = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  const handleInstallAndRestartNow = useCallback(async () => {
    clearCountdown();
    const target = readyUpdateRef.current;
    try {
      if (target?.rawUpdate) {
        await updateService.installAndRestart(target.rawUpdate);
      } else {
        await updateService.relaunch();
      }
    } catch (err) {
      console.error('Failed to install update / restart application:', err);
      readyUpdateRef.current = null;
      updateStatus('idle');
      isBusyRef.current = false;
    }
  }, [clearCountdown, updateStatus]);

  const startAutoRestartCountdown = useCallback(() => {
    setCountdown(5);
    clearCountdown();

    countdownTimerRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearCountdown();
          void handleInstallAndRestartNow();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [clearCountdown, handleInstallAndRestartNow]);

  const runAutoUpdateCheck = useCallback(async () => {
    // Single-flight guard: never overlap checks/downloads or re-download an already-ready update
    if (isBusyRef.current || statusRef.current === 'downloading' || statusRef.current === 'ready') {
      return;
    }

    isBusyRef.current = true;
    try {
      updateStatus('checking');
      const info = await updateService.checkForUpdates();

      if (info && info.available && info.rawUpdate) {
        if (postponedVersionRef.current === info.latestVersion) {
          updateStatus('postponed');
          isBusyRef.current = false;
          return;
        }

        setUpdateInfo(info);
        setIsDismissed(false);
        updateStatus('downloading');
        setProgress(0);

        // Download & verify first WITHOUT killing the app yet
        await updateService.downloadOnly(info.rawUpdate, (p) => {
          setProgress(p.percent);
        });

        readyUpdateRef.current = info;
        updateStatus('ready');
        startAutoRestartCountdown();
      } else {
        updateStatus('idle');
      }
    } catch (err) {
      console.warn('[AutoUpdateManager] Background update check/download skipped:', err);
      updateStatus('idle');
    } finally {
      if (!readyUpdateRef.current) {
        isBusyRef.current = false;
      }
    }
  }, [startAutoRestartCountdown, updateStatus]);

  useEffect(() => {
    if (!isTauri()) return;
    const isAutoUpdateEnabled = localStorage.getItem('auto_update_enabled') !== 'false';
    if (!isAutoUpdateEnabled) return;

    const initialTimer = setTimeout(() => {
      void runAutoUpdateCheck();
    }, 4000);

    const intervalTimer = setInterval(() => {
      const currentAuto = localStorage.getItem('auto_update_enabled') !== 'false';
      if (currentAuto && statusRef.current === 'idle' && !isBusyRef.current) {
        void runAutoUpdateCheck();
      }
    }, 1000 * 60 * 5);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
      clearCountdown();
    };
  }, [runAutoUpdateCheck, clearCountdown]);

  const handlePostpone = () => {
    clearCountdown();
    if (updateInfo?.latestVersion) {
      postponedVersionRef.current = updateInfo.latestVersion;
    }
    readyUpdateRef.current = null;
    isBusyRef.current = false;
    updateStatus('postponed');
    setIsDismissed(true);
  };

  if (isDismissed || status === 'idle' || status === 'checking') {
    return null;
  }

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: 99999,
        maxWidth: '420px',
        width: 'calc(100% - 48px)',
        backgroundColor: 'var(--color-surface, #FFFFFF)',
        borderRadius: '16px',
        border: '1.5px solid var(--color-primary-800, #064D3D)',
        boxShadow: '0 12px 32px -4px rgba(6, 77, 61, 0.25), 0 4px 12px rgba(0,0,0,0.08)',
        padding: '18px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        animation: 'slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      <style>{`
        @keyframes slideUp {
          from { transform: translateY(30px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
      `}</style>

      {/* Top Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              backgroundColor: 'var(--color-primary-100, #ECFDF5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--color-primary-800, #064D3D)',
              flexShrink: 0,
            }}
          >
            {status === 'downloading' ? (
              <RefreshCw size={18} className="animate-spin" />
            ) : status === 'ready' ? (
              <CheckCircle2 size={20} color="var(--color-success, #16A34A)" />
            ) : (
              <Sparkles size={18} />
            )}
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--color-neutral-900, #0C1711)' }}>
              {status === 'downloading'
                ? `Updating Garhwal Lights IMS (v${updateInfo?.latestVersion || ''})`
                : `Update Ready to Install (v${updateInfo?.latestVersion || ''})`}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--color-neutral-500, #6B7280)', marginTop: '2px' }}>
              {status === 'downloading'
                ? 'Downloading new release files in the background...'
                : `Installing & restarting automatically in ${countdown}s...`}
            </div>
          </div>
        </div>

        <button
          onClick={handlePostpone}
          title="Postpone update"
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: '4px',
            color: 'var(--color-neutral-400, #9CA3AF)',
            borderRadius: '6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <X size={16} />
        </button>
      </div>

      {/* Downloading Progress Bar */}
      {status === 'downloading' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, color: 'var(--color-neutral-600)' }}>
            <span>Downloading update packages</span>
            <span>{progress}%</span>
          </div>
          <div
            style={{
              width: '100%',
              height: '6px',
              backgroundColor: 'var(--color-neutral-200, #E5E7EB)',
              borderRadius: '9999px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${progress}%`,
                backgroundColor: 'var(--color-primary-800, #064D3D)',
                borderRadius: '9999px',
                transition: 'width 0.25s ease',
              }}
            />
          </div>
        </div>
      )}

      {/* Ready / Restart Action Banner */}
      {status === 'ready' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
          <Button
            variant="primary"
            size="sm"
            style={{ flex: 1, padding: '8px 12px' }}
            icon={<ArrowUpCircle size={15} color="#FFFFFF" />}
            onClick={handleInstallAndRestartNow}
          >
            Install &amp; Restart Now ({countdown}s)
          </Button>
          <Button
            variant="outlined"
            size="sm"
            icon={<Clock size={14} />}
            onClick={handlePostpone}
            title="Postpone install for later"
          >
            Postpone
          </Button>
        </div>
      )}
    </div>
  );
};
