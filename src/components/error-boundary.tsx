import { Component, ReactNode } from 'react';
import { Button } from '@/components/ui/button';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const errorMessage = this.state.error?.message || '未知错误';
      const errorStack = this.state.error?.stack?.split('\n').slice(0, 6).join('\n');

      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-muted p-4">
          <div className="max-w-2xl text-center">
            <h1 className="text-lg font-semibold text-foreground">出错了</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              应用遇到了意外错误，请尝试刷新页面。
            </p>
            <div className="mt-4 rounded-lg border border-border bg-background p-3 text-left">
              <div className="text-xs font-medium text-muted-foreground">错误信息</div>
              <div className="mt-1 break-all font-mono text-xs text-foreground">{errorMessage}</div>
              {errorStack ? (
                <pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-all font-mono text-[11px] leading-5 text-muted-foreground">
                  {errorStack}
                </pre>
              ) : null}
            </div>
          </div>
          <Button onClick={this.handleReload}>
            刷新页面
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}
