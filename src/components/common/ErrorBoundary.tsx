import React from 'react';
import { auditService } from '../../services/auditService';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected application error',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    const stack = [error?.stack, errorInfo?.componentStack].filter(Boolean).join('\n\n');
    auditService.logCrash(
      error?.message || 'React ErrorBoundary crash',
      stack,
      window.location.pathname + window.location.search
    );
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '32px',
            backgroundColor: '#F8FAFC',
            fontFamily: 'system-ui, sans-serif',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              maxWidth: '520px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #FECACA',
              borderRadius: '14px',
              padding: '28px',
              boxShadow: '0 10px 30px rgba(0,0,0,0.08)',
            }}
          >
            <h2 style={{ margin: '0 0 8px', color: '#B91C1C', fontSize: '20px', fontWeight: 800 }}>
              Something went wrong
            </h2>
            <p style={{ margin: '0 0 16px', color: '#475569', fontSize: '13.5px', lineHeight: 1.5 }}>
              This error has been automatically logged with device details for the Developer Console.
            </p>
            <div
              style={{
                padding: '10px 12px',
                backgroundColor: '#FEF2F2',
                borderRadius: '8px',
                fontSize: '12px',
                fontFamily: 'monospace',
                color: '#991B1B',
                marginBottom: '18px',
                wordBreak: 'break-word',
              }}
            >
              {this.state.errorMessage}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: '10px 20px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#064D3D',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '13.5px',
                cursor: 'pointer',
              }}
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
