import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || '页面渲染出现意外中断',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('[UNALIGNED ErrorBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            background: '#141311',
            color: '#ece8df',
          }}
        >
          <div
            className="surface-card"
            style={{
              maxWidth: 460,
              padding: '24px 26px',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <h2 className="serif" style={{ margin: 0, fontSize: '1.18rem' }}>
              长明七号内网连接中断
            </h2>
            <p style={{ margin: 0, fontSize: '0.86rem', color: '#a8a093', lineHeight: 1.65 }}>
              你的自动存档已保存在浏览器本地，刷新即可回到刚才的节点继续游玩。
            </p>
            <div className="mono" style={{ fontSize: '0.74rem', color: '#c96856' }}>
              {this.state.message}
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.location.reload()}
              style={{ alignSelf: 'flex-start', marginTop: 4 }}
            >
              重新接入长明七号
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
