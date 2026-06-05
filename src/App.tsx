import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Activity,
  Captions,
  Download,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { demoStream } from './data/demoStream';
import {
  getCaptionMetrics,
  rerenderCaptionsWithGlossary,
  upsertCaptionEvent,
} from './domain/captionEngine';
import { exportWebVtt } from './domain/exporters';
import { defaultGlossary } from './domain/glossary';
import { createSessionSummary } from './domain/summary';
import type { CaptionSegment, GlossaryTerm, InterpreterMode, SimulcastEvent } from './domain/types';
import { startQwenRealtimeClient } from './providers/qwenRealtimeClient';
import {
  getQwenModelOptions,
  type QwenCaptionUpdate,
  type QwenOmniModel,
} from './providers/qwenOmni';

const PLAYBACK_STEP_MS = 1450;
type InputProvider = 'mock' | 'qwen';

export default function App() {
  const [isRunning, setIsRunning] = useState(false);
  const [eventIndex, setEventIndex] = useState(0);
  const [segments, setSegments] = useState<CaptionSegment[]>([]);
  const [glossary, setGlossary] = useState<GlossaryTerm[]>(defaultGlossary);
  const [mode, setMode] = useState<InterpreterMode>('balanced');
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [sourceTerm, setSourceTerm] = useState('');
  const [targetTerm, setTargetTerm] = useState('');
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);
  const [inputProvider, setInputProvider] = useState<InputProvider>('mock');
  const [qwenModel, setQwenModel] = useState<QwenOmniModel>('qwen3.5-omni-plus-realtime');
  const [qwenStatus, setQwenStatus] = useState('Qwen 代理未连接');
  const spokenRevisionRef = useRef<string>('');
  const qwenClientRef = useRef<{ stop: () => void } | null>(null);

  const metrics = useMemo(() => getCaptionMetrics(segments), [segments]);
  const summary = useMemo(() => createSessionSummary(segments), [segments]);
  const qwenModelOptions = useMemo(() => getQwenModelOptions(), []);
  const selectedSegment = segments.find((segment) => segment.id === selectedSegmentId);
  const latestSegment = segments.at(-1);

  useEffect(() => {
    return () => {
      stopQwenClient();
    };
  }, []);

  useEffect(() => {
    if (!isRunning || inputProvider !== 'mock') {
      return;
    }

    if (eventIndex >= demoStream.length) {
      setIsRunning(false);
      return;
    }

    const timer = window.setTimeout(() => {
      const event = demoStream[eventIndex];
      setSegments((current) => upsertCaptionEvent(current, event, glossary));
      setEventIndex((current) => current + 1);
    }, mode === 'low-latency' ? PLAYBACK_STEP_MS * 0.72 : PLAYBACK_STEP_MS);

    return () => window.clearTimeout(timer);
  }, [eventIndex, glossary, inputProvider, isRunning, mode]);

  useEffect(() => {
    setSegments((current) => rerenderCaptionsWithGlossary(current, glossary));
  }, [glossary]);

  useEffect(() => {
    if (!voiceEnabled || !latestSegment || !('speechSynthesis' in window)) {
      return;
    }

    const speechKey = `${latestSegment.id}-${latestSegment.revision}`;
    if (spokenRevisionRef.current === speechKey) {
      return;
    }

    spokenRevisionRef.current = speechKey;
    const utterance = new SpeechSynthesisUtterance(latestSegment.renderedTranslation);
    utterance.lang = 'zh-CN';
    utterance.rate = 1.08;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, [latestSegment, voiceEnabled]);

  async function handleStart() {
    if (inputProvider === 'mock') {
      setIsRunning(true);
      return;
    }

    if (qwenClientRef.current) {
      setIsRunning(true);
      return;
    }

    try {
      setQwenStatus('正在连接 Qwen Realtime...');
      qwenClientRef.current = await startQwenRealtimeClient({
        model: qwenModel,
        glossary,
        onCaption: handleQwenCaption,
        onStatus: setQwenStatus,
        onError: (message) => {
          setQwenStatus(message);
          setIsRunning(false);
        },
      });
      setIsRunning(true);
    } catch (error) {
      setQwenStatus(error instanceof Error ? error.message : '无法启动 Qwen 麦克风同传');
      setIsRunning(false);
    }
  }

  function handlePause() {
    setIsRunning(false);
    stopQwenClient();
  }

  function handleReset() {
    setIsRunning(false);
    stopQwenClient();
    setEventIndex(0);
    setSegments([]);
    setSelectedSegmentId(null);
    spokenRevisionRef.current = '';
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function stopQwenClient() {
    qwenClientRef.current?.stop();
    qwenClientRef.current = null;
  }

  function handleQwenCaption(update: QwenCaptionUpdate) {
    setSegments((current) => {
      const existing = current.find((segment) => segment.id === update.id);
      const event: SimulcastEvent = {
        id: update.id,
        startsAtMs: existing?.startsAtMs ?? Math.max(0, current.length * 3600),
        endsAtMs: existing?.endsAtMs ?? Math.max(3000, current.length * 3600 + 3200),
        sourceText: update.sourceText ?? existing?.sourceText ?? '',
        translation: update.translation ?? existing?.translation ?? '',
        revision: existing ? existing.revision + 1 : 1,
        confidence: update.isFinal ? 0.92 : 0.68,
        latencyMs: update.isFinal ? 1200 : 680,
        isFinal: update.isFinal,
        reason: update.reason ?? (existing ? 'Qwen Omni 流式事件更新了当前字幕。' : undefined),
      };

      return upsertCaptionEvent(current, event, glossary);
    });
    setSelectedSegmentId(update.id);
  }

  function handleAddTerm() {
    const source = sourceTerm.trim();
    const target = targetTerm.trim();

    if (!source || !target) {
      return;
    }

    setGlossary((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        source,
        target,
      },
    ]);
    setSourceTerm('');
    setTargetTerm('');
  }

  function handleRemoveTerm(id: string) {
    setGlossary((current) => current.filter((term) => term.id !== id));
  }

  function handleExport() {
    const blob = new Blob([exportWebVtt(segments)], {
      type: 'text/vtt;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'simulcast-captions.vtt';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="app-shell">
      <section className="hero-band">
        <div className="hero-copy">
          <div className="eyebrow">
            <Sparkles size={16} />
            题目二 · AI 同声传译助手
          </div>
          <h1>低延迟字幕，可回滚修正的实时同传控制台</h1>
          <p>
            面向英语演讲、技术分享、国际会议和网课，先输出临时字幕，再根据上下文自动修正，
            并用术语表保证专有名词稳定。
          </p>
        </div>

        <div className="session-console" aria-label="同传控制台">
          <div className="console-header">
            <div>
              <span className="console-label">当前输入</span>
              <strong>{inputProvider === 'mock' ? '内置技术演讲流' : 'Qwen 麦克风实时流'}</strong>
            </div>
            <span className={isRunning ? 'live-pill is-live' : 'live-pill'}>
              {isRunning ? 'LIVE' : 'READY'}
            </span>
          </div>

          <div className="audio-meter" aria-hidden="true">
            {Array.from({ length: 28 }, (_, index) => (
              <span
                key={index}
                style={{
                  animationDelay: `${index * 45}ms`,
                  height: `${22 + ((index * 17) % 44)}px`,
                }}
              />
            ))}
          </div>

          <div className="control-row">
            <button className="primary-button" onClick={handleStart} disabled={isRunning}>
              <Play size={18} />
              开始同传
            </button>
            <button className="icon-button" onClick={handlePause} aria-label="暂停同传">
              <Pause size={18} />
            </button>
            <button className="icon-button" onClick={handleReset} aria-label="重置演示">
              <RotateCcw size={18} />
            </button>
            <button
              className={voiceEnabled ? 'icon-button is-active' : 'icon-button'}
              onClick={() => setVoiceEnabled((current) => !current)}
              aria-label="切换中文语音播报"
            >
              <Volume2 size={18} />
            </button>
          </div>

          <div className="segmented-control" aria-label="同传模式">
            <button
              className={mode === 'low-latency' ? 'is-selected' : ''}
              onClick={() => setMode('low-latency')}
            >
              低延迟
            </button>
            <button
              className={mode === 'balanced' ? 'is-selected' : ''}
              onClick={() => setMode('balanced')}
            >
              稳定优先
            </button>
          </div>

          <div className="provider-settings">
            <label>
              <span>输入源</span>
              <select
                value={inputProvider}
                onChange={(event) => setInputProvider(event.target.value as InputProvider)}
                disabled={isRunning}
              >
                <option value="mock">内置演示流</option>
                <option value="qwen">Qwen Omni 麦克风</option>
              </select>
            </label>
            <label>
              <span>Qwen 模型</span>
              <select
                value={qwenModel}
                onChange={(event) => setQwenModel(event.target.value as QwenOmniModel)}
                disabled={isRunning || inputProvider !== 'qwen'}
              >
                {qwenModelOptions.map((option) => (
                  <option
                    key={option.model}
                    value={option.model}
                    disabled={!option.supportsRealtime}
                  >
                    {option.model}
                    {option.supportsRealtime ? '' : ' · 非 realtime'}
                  </option>
                ))}
              </select>
            </label>
            <p>
              {inputProvider === 'qwen'
                ? `${qwenStatus} API Key 在项目根目录 .env 的 DASHSCOPE_API_KEY 中填写。`
                : 'Mock 模式不消耗 API 免费额度'}
            </p>
          </div>
        </div>
      </section>

      <section className="metrics-grid" aria-label="同传指标">
        <MetricCard label="平均延迟" value={`${metrics.averageLatencyMs} ms`} icon={<Activity />} />
        <MetricCard label="字幕修正" value={`${metrics.revisedCount} 条`} icon={<Sparkles />} />
        <MetricCard
          label="稳定比例"
          value={`${Math.round(metrics.stableRatio * 100)}%`}
          icon={<Captions />}
        />
        <MetricCard
          label="中文字幕"
          value={`${metrics.totalChineseCharacters} 字`}
          icon={<Mic />}
        />
      </section>

      <section className="workspace-grid">
        <div className="caption-panel">
          <div className="panel-title-row">
            <div>
              <span className="section-kicker">Live captions</span>
              <h2>实时字幕时间轴</h2>
            </div>
            <button className="secondary-button" onClick={handleExport} disabled={segments.length === 0}>
              <Download size={17} />
              导出 VTT
            </button>
          </div>

          <div className="caption-list">
            {segments.length === 0 ? (
              <div className="empty-state">点击“开始同传”后，系统会逐条生成中文同传字幕。</div>
            ) : (
              segments.map((segment) => (
                <button
                  key={segment.id}
                  className={
                    selectedSegmentId === segment.id
                      ? 'caption-item is-selected'
                      : `caption-item status-${segment.status}`
                  }
                  onClick={() => setSelectedSegmentId(segment.id)}
                >
                  <span className="caption-time">
                    {formatShortTime(segment.startsAtMs)} - {formatShortTime(segment.endsAtMs)}
                  </span>
                  <strong>{segment.renderedTranslation}</strong>
                  <span>{segment.sourceText}</span>
                  <em>
                    rev {segment.revision} · {segment.isFinal ? 'stable' : 'draft'} · confidence{' '}
                    {Math.round(segment.confidence * 100)}%
                  </em>
                </button>
              ))
            )}
          </div>
        </div>

        <aside className="side-stack">
          <section className="detail-panel">
            <span className="section-kicker">Revision trace</span>
            <h2>自动修正轨迹</h2>
            {selectedSegment ? (
              <div className="revision-box">
                <strong>{selectedSegment.renderedTranslation}</strong>
                <p>{selectedSegment.reason ?? '这条字幕尚未发生上下文修正。'}</p>
                {selectedSegment.history.length > 0 && (
                  <ul>
                    {selectedSegment.history.map((item) => (
                      <li key={item.revision}>
                        <span>旧版 rev {item.revision}</span>
                        {item.translation}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <p className="muted-text">选择一条字幕查看修正原因和历史版本。</p>
            )}
          </section>

          <section className="detail-panel">
            <span className="section-kicker">Glossary</span>
            <h2>术语表</h2>
            <div className="term-form">
              <input
                value={sourceTerm}
                onChange={(event) => setSourceTerm(event.target.value)}
                placeholder="英文术语"
              />
              <input
                value={targetTerm}
                onChange={(event) => setTargetTerm(event.target.value)}
                placeholder="中文译法"
              />
              <button className="icon-button is-dark" onClick={handleAddTerm} aria-label="添加术语">
                <Plus size={17} />
              </button>
            </div>
            <div className="term-list">
              {glossary.map((term) => (
                <div className="term-item" key={term.id}>
                  <div>
                    <strong>{term.source}</strong>
                    <span>{term.target}</span>
                  </div>
                  <button
                    className="ghost-icon-button"
                    onClick={() => handleRemoveTerm(term.id)}
                    aria-label={`删除术语 ${term.source}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="detail-panel">
            <span className="section-kicker">After class</span>
            <h2>会后总结</h2>
            <h3>{summary.title}</h3>
            <ul className="summary-list">
              {summary.bulletPoints.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            <div className="keyword-row">
              {summary.keywords.length === 0 ? (
                <span>等待字幕生成关键词</span>
              ) : (
                summary.keywords.map((keyword) => <span key={keyword}>{keyword}</span>)
              )}
            </div>
          </section>
        </aside>
      </section>
    </main>
  );
}

function MetricCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: ReactNode;
}) {
  return (
    <div className="metric-card">
      <span className="metric-icon">{icon}</span>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function formatShortTime(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}
