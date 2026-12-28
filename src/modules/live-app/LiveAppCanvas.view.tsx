import { useEffect, useRef, useState } from 'react';
import { Code2, Download, Eye, Maximize2, Minimize2, ShieldCheck } from 'lucide-react';
import type { GenerationPhase } from './live-app.service.ts';

interface LiveAppCanvasProps {
  title: string;
  html: string;
  streamingHtml: string;
  phase: GenerationPhase;
  phaseDetail: string;
  isStreaming: boolean;
}

export function LiveAppCanvasView({
  title,
  html,
  streamingHtml,
  phase,
  phaseDetail,
  isStreaming,
}: LiveAppCanvasProps) {
  const [viewMode, setViewMode] = useState<'app' | 'code'>('app');
  const [fullscreen, setFullscreen] = useState(false);
  const codeEndRef = useRef<HTMLPreElement>(null);

  const displayedCode = isStreaming ? streamingHtml : html;

  useEffect(() => {
    if (isStreaming && viewMode === 'code' && codeEndRef.current) {
      codeEndRef.current.scrollTop = codeEndRef.current.scrollHeight;
    }
  }, [displayedCode, isStreaming, viewMode]);

  const handleDownloadHtml = () => {
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chameleon-live-app.html';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      className={
        fullscreen
          ? 'fixed inset-0 z-50 flex flex-col p-4'
          : 'overflow-hidden rounded-3xl border'
      }
      style={{
        backgroundColor: 'var(--surface-card)',
        borderColor: 'var(--border-subtle)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-elevated)' }}
      >
        <div className="flex items-center gap-2 text-xs">
          <span
            className="inline-flex h-2 w-2 rounded-full"
            style={{
              backgroundColor: isStreaming ? 'var(--status-warn)' : 'var(--status-success)',
            }}
          />
          <span className="font-semibold">
            {isStreaming ? phaseDetail : 'Live & Interactive'}
          </span>
          {displayedCode.length > 0 && (
            <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
              ({displayedCode.length.toLocaleString()} chars)
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <div
            className="flex rounded-full p-0.5"
            style={{ backgroundColor: 'var(--surface-card)' }}
          >
            <button
              type="button"
              onClick={() => setViewMode('app')}
              aria-pressed={viewMode === 'app'}
              className="flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold"
              style={{
                backgroundColor: viewMode === 'app' ? 'var(--brand-primary)' : 'transparent',
                color: viewMode === 'app' ? 'var(--brand-on-primary)' : 'var(--text-main)',
              }}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Live App
            </button>
            <button
              type="button"
              onClick={() => setViewMode('code')}
              aria-pressed={viewMode === 'code'}
              className="flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold"
              style={{
                backgroundColor: viewMode === 'code' ? 'var(--brand-primary)' : 'transparent',
                color: viewMode === 'code' ? 'var(--brand-on-primary)' : 'var(--text-main)',
              }}
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              Code
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadHtml}
            disabled={!html || isStreaming}
            aria-label="Download standalone HTML"
            className="flex h-10 w-10 items-center justify-center rounded-full disabled:opacity-40"
            style={{ backgroundColor: 'var(--surface-card)', color: 'var(--text-main)' }}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setFullscreen((prev) => !prev)}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Open fullscreen'}
            className="flex h-10 w-10 items-center justify-center rounded-full"
            style={{ backgroundColor: 'var(--surface-card)', color: 'var(--text-main)' }}
          >
            {fullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {viewMode === 'code' || (isStreaming && !html) ? (
        <div className={fullscreen ? 'flex flex-1 flex-col overflow-hidden' : 'relative'}>
          {isStreaming && viewMode === 'app' && (
            <div
              className="flex items-center justify-between gap-2 border-b px-4 py-2 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--text-main)',
              }}
            >
              <span>Building interface live ({phase})...</span>
              <span className="inline-flex items-center gap-1 font-mono" style={{ color: 'var(--text-muted)' }}>
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Sandboxed iframe
              </span>
            </div>
          )}
          <pre
            ref={codeEndRef}
            className={`${fullscreen ? 'flex-1' : 'h-[580px]'} overflow-auto p-5 font-mono text-xs leading-relaxed`}
            style={{ backgroundColor: '#111113', color: '#e4e4e7' }}
          >
            {displayedCode || 'Preparing live interface stream...'}
          </pre>
        </div>
      ) : (
        <iframe
          title={title}
          sandbox="allow-scripts allow-downloads allow-forms"
          srcDoc={html}
          className={`w-full border-0 bg-white ${fullscreen ? 'flex-1' : 'h-[76vh] min-h-[680px]'}`}
        />
      )}
    </section>
  );
}
