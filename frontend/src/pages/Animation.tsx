/**
 * Animation Studio: keyframes of the full fractal state on a timeline,
 * server-rendered preview with frame cache, interpolated-state readout and
 * background export (ZIP of PNG frames / GIF / MP4).
 */
import { Clapperboard, Film, Plus, ZoomIn } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorText } from '../api/client';
import type { ColorParams, Easing, FractalParams, Keyframe } from '../api/types';
import ExportPanel from '../components/animation/ExportPanel';
import { useExportJob } from '../components/animation/useExportJob';
import KeyframeInspector from '../components/animation/KeyframeInspector';
import { paramsSummary } from '../components/animation/paramsSummary';
import PreviewViewer from '../components/animation/PreviewViewer';
import ThumbStrip from '../components/animation/ThumbStrip';
import Timeline from '../components/animation/Timeline';
import Transport from '../components/animation/Transport';
import {
  frameCount,
  insertKeyframe,
  moveKeyframe,
  quantize,
  removeKeyframe,
  replaceKeyframeAt,
  sortKeyframes,
  zoomDive
} from '../components/animation/timelineMath';
import { useFrameCache } from '../components/animation/useFrameCache';
import { Button, Chip, EmptyState, Select, Tabs } from '../components/ui';
import { useFF } from '../lib/store';
import { MIN_SPAN } from '../lib/view';

const PREVIEW_RES = { '320x240': [320, 240], '480x360': [480, 360] } as const;
type PreviewRes = keyof typeof PREVIEW_RES;
const PREVIEW_FPS = ['6', '12', '24'] as const;
const PREFETCH = 10;

export default function Animation() {
  const { t, label, animation, setAnimation, params, color, loadState, notify, askConfirm, catalog, spec } = useFF();
  const navigate = useNavigate();
  const keyframes = useMemo(() => sortKeyframes(animation.keyframes), [animation.keyframes]);
  const { duration, fps } = animation;
  const maxFrames = catalog?.limits.max_animation_frames ?? 1800;
  const formats = catalog?.animation.formats ?? ['zip', 'gif'];
  const total = frameCount(duration, fps);
  const endTime = (total - 1) / fps;

  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [selected, setSelected] = useState(-1);
  const [res, setRes] = useState<PreviewRes>('320x240');
  const [pfpsSel, setPfpsSel] = useState<(typeof PREVIEW_FPS)[number]>('12');
  const [buffering, setBuffering] = useState(false);
  const [tab, setTab] = useState<'kf' | 'export'>('kf');
  const [interp, setInterp] = useState<{ time: number; params: Partial<FractalParams> } | null>(null);
  const [interpError, setInterpError] = useState<string | null>(null);
  const exportJob = useExportJob(t, notify);

  const pfps = Math.min(Number(pfpsSel), fps);
  const [pw, ph] = PREVIEW_RES[res];
  const { cache, version } = useFrameCache(keyframes, pw, ph, 3);

  const timeRef = useRef(time);
  timeRef.current = time;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const kfRef = useRef(keyframes);
  kfRef.current = keyframes;

  const fractalName = useCallback(
    (id: string | undefined) => {
      const s = id ? spec(id as FractalParams['fractal']) : undefined;
      return s ? label(s.name) : id || '—';
    },
    [spec, label]
  );

  // keep selection / playhead valid
  useEffect(() => {
    if (selected >= keyframes.length) setSelected(keyframes.length - 1);
  }, [keyframes.length, selected]);
  useEffect(() => {
    if (time > Math.max(endTime, 0)) setTime(Math.max(0, quantize(endTime, fps)));
  }, [endTime, fps, time]);

  const setKeyframes = useCallback((kfs: Keyframe[]) => setAnimation({ keyframes: kfs }), [setAnimation]);

  const seek = useCallback(
    (tm: number) => {
      setPlaying(false);
      setBuffering(false);
      setTime(Math.max(0, Math.min(Math.max(endTime, 0), quantize(tm, fps))));
    },
    [endTime, fps]
  );

  // ------------------------------------------------------------ playback (buffer-gated: advances only to cached frames)
  useEffect(() => {
    if (!playing || !cache) return undefined;
    const step = 1 / pfps;
    const lastQ = Math.floor(endTime * pfps + 1e-6) / pfps;
    const nextOf = (cur: number): number | null => {
      const n = quantize(cur + step, pfps);
      if (n > lastQ + 1e-9) return loop ? 0 : null;
      return n;
    };
    // timer-driven (not rAF) so playback keeps its pace when the browser throttles animation frames
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastAdvance = performance.now();
    const tick = () => {
      const now = performance.now();
      const cur = timeRef.current;
      let p = cur;
      for (let i = 0; i < PREFETCH; i += 1) {
        const n = nextOf(p);
        if (n === null) break;
        cache.request(n).catch(() => undefined);
        p = n;
      }
      const next = nextOf(cur);
      if (next === null) {
        setPlaying(false);
        setBuffering(false);
        return;
      }
      if (now - lastAdvance >= step * 1000) {
        if (cache.has(next)) {
          setTime(next);
          setBuffering(false);
          lastAdvance = now;
        } else {
          setBuffering(true);
        }
      }
      timer = setTimeout(tick, Math.max(8, Math.min(40, step * 250)));
    };
    tick();
    return () => clearTimeout(timer);
  }, [playing, cache, pfps, endTime, loop]);

  const togglePlay = useCallback(() => {
    if (!keyframes.length) return;
    if (playing) {
      setPlaying(false);
      setBuffering(false);
      return;
    }
    const startAt = timeRef.current >= endTime - 1e-9 ? 0 : Math.floor(timeRef.current * pfps + 1e-6) / pfps;
    setTime(quantize(startAt, pfps));
    setPlaying(true);
  }, [keyframes.length, playing, endTime, pfps]);

  // ------------------------------------------------------------ interpolated state at the playhead
  const stateTime = playing ? Math.floor(time * 2) / 2 : time;
  useEffect(() => {
    if (!keyframes.length) {
      setInterp(null);
      return undefined;
    }
    let alive = true;
    const id = setTimeout(() => {
      api
        .animationState({ keyframes, time: stateTime })
        .then((r) => {
          if (alive) {
            setInterp({ time: r.time, params: r.params });
            setInterpError(null);
          }
        })
        .catch((e: unknown) => {
          if (alive) setInterpError(errorText(e));
        });
    }, 140);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [keyframes, stateTime]);

  // ------------------------------------------------------------ keyframe editing
  const newKeyframe = (tm: number, p: FractalParams = params, c: ColorParams = color): Keyframe => ({
    time: tm,
    params: { ...p },
    color: { ...c },
    easing: 'ease-in-out'
  });

  const addAt = (tm: number) => {
    const kf = newKeyframe(quantize(tm, fps));
    const r = insertKeyframe(kfRef.current, kf, fps);
    if (r.ok) {
      setKeyframes(r.keyframes);
      setSelected(r.index);
      notify(t('anim.added', { time: kf.time.toFixed(3) }), 'ok');
    } else if (r.reason === 'conflict') {
      askConfirm({
        title: t('anim.replaceTitle'),
        message: t('anim.replaceMsg', { time: kfRef.current[r.index].time.toFixed(3) }),
        confirmLabel: t('anim.replace'),
        onConfirm: () => {
          const out = replaceKeyframeAt(kfRef.current, { ...kf, easing: kfRef.current[r.index].easing }, fps);
          setKeyframes(out.keyframes);
          setSelected(out.index);
        }
      });
    } else {
      notify(t(r.reason === 'limit' ? 'anim.limitKeys' : 'anim.outOfRange'), 'err');
    }
  };

  const onMove = (_i: number, tm: number) => {
    const idx = selectedRef.current;
    const r = moveKeyframe(kfRef.current, idx, Math.min(tm, 600), fps);
    if (r.moved) {
      setKeyframes(r.keyframes);
      setSelected(r.index);
    }
  };

  const onTimeEdit = (i: number, tm: number) => {
    const r = moveKeyframe(kfRef.current, i, tm, fps);
    if (r.moved) {
      setKeyframes(r.keyframes);
      setSelected(r.index);
    } else if (quantize(tm, fps) !== kfRef.current[i]?.time) {
      notify(t('anim.conflict'), 'err');
    }
  };

  const onEasing = (i: number, e: Easing) =>
    setKeyframes(kfRef.current.map((k, j) => (j === i ? { ...k, easing: e } : k)));

  const onUpdate = (i: number) => {
    setKeyframes(kfRef.current.map((k, j) => (j === i ? { ...k, params: { ...params }, color: { ...color } } : k)));
    notify(t('anim.updated'), 'ok');
  };

  const onApply = (i: number) => {
    if (i < 0 || i >= kfRef.current.length) return;
    const k = kfRef.current[i];
    loadState(k.params, k.color);
    notify(t('anim.applied'), 'ok');
  };

  const onDelete = (i: number) => {
    if (i < 0 || i >= kfRef.current.length) return;
    const k = kfRef.current[i];
    askConfirm({
      title: t('anim.deleteTitle'),
      message: t('anim.deleteMsg', { time: k.time.toFixed(3) }),
      confirmLabel: t('common.delete'),
      danger: true,
      onConfirm: () => {
        setKeyframes(removeKeyframe(kfRef.current, i));
        setSelected(-1);
      }
    });
  };

  const diveEnd = quantize(endTime, fps);
  const diveDisabled =
    params.span / 1000 < MIN_SPAN ? t('anim.diveTooDeep') : diveEnd <= 0 ? t('anim.diveTooShort') : null;
  const doZoomDive = () => {
    const apply = () => {
      setKeyframes(zoomDive(params, color, diveEnd));
      setSelected(1);
      seek(0);
      notify(t('anim.diveCreated'), 'ok');
    };
    if (kfRef.current.length) {
      askConfirm({
        title: t('anim.diveTitle'),
        message: t('anim.diveReplace', { n: kfRef.current.length }),
        confirmLabel: t('anim.replace'),
        onConfirm: apply
      });
    } else apply();
  };

  const jumpKey = (dir: -1 | 1) => {
    const ks = kfRef.current;
    const cur = timeRef.current;
    const k = dir > 0 ? ks.find((x) => x.time > cur + 1e-9) : [...ks].reverse().find((x) => x.time < cur - 1e-9);
    if (k) {
      seek(k.time);
      setSelected(ks.indexOf(k));
    }
  };

  // ------------------------------------------------------------ keyboard
  const onKeyDown = (e: React.KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag) || (e.target as HTMLElement).isContentEditable) return;
    if (e.key === ' ' && tag !== 'BUTTON') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      if (!keyframes.length) return;
      e.preventDefault();
      seek(timeRef.current + (e.key === 'ArrowRight' ? 1 : -1) / fps);
    } else if (e.key === 'Home') {
      e.preventDefault();
      seek(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      seek(endTime);
    }
  };

  const hasKeys = keyframes.length > 0;
  const summary = interp ? paramsSummary(interp.params, t, fractalName) : [];

  return (
    <div className="flex h-full min-h-0 flex-col outline-none" onKeyDown={onKeyDown} tabIndex={-1}>
      <div className="flex min-h-9 shrink-0 flex-wrap items-center gap-1.5 border-b border-ff-line bg-ff-panel px-2 py-1">
        <Clapperboard size={13} className="text-ff-accent" aria-hidden />
        <span className="text-[12px] font-medium text-ff-ink">{t('anim.title')}</span>
        <Chip tone="cyan">
          {keyframes.length} {t('anim.keysShort')}
        </Chip>
        <div className="mx-1 h-4 w-px bg-ff-line" />
        <Button size="xs" icon={Plus} onClick={() => addAt(time)} title={t('anim.addHint')}>
          {t('anim.add')}
        </Button>
        <Button
          size="xs"
          icon={ZoomIn}
          onClick={doZoomDive}
          disabled={!!diveDisabled}
          title={diveDisabled || t('anim.diveHint')}
        >
          {t('anim.dive')}
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px] text-ff-mute">{t('anim.previewRes')}</span>
          <Select
            ariaLabel={t('anim.previewRes')}
            className="w-[96px]"
            value={res}
            onChange={setRes}
            options={(Object.keys(PREVIEW_RES) as PreviewRes[]).map((r) => ({ value: r, label: r.replace('x', '×') }))}
          />
          <span className="text-[10.5px] text-ff-mute">{t('anim.previewFps')}</span>
          <Select
            ariaLabel={t('anim.previewFps')}
            className="w-[64px]"
            value={pfpsSel}
            onChange={setPfpsSel}
            options={PREVIEW_FPS.map((f) => ({ value: f, label: f }))}
          />
          <Button
            size="xs"
            variant="primary"
            icon={Film}
            onClick={() => setTab('export')}
            disabled={!hasKeys}
            title={hasKeys ? undefined : t('anim.exp.noKeys')}
          >
            {t('common.export')}
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="relative min-h-[220px] flex-1 overflow-hidden bg-ff-bg">
            {hasKeys ? (
              <PreviewViewer cache={cache} version={version} want={time} width={pw} height={ph} t={t} />
            ) : (
              <div className="flex h-full items-center justify-center">
                <EmptyState
                  icon={Clapperboard}
                  title={t('anim.empty.title')}
                  description={t('anim.empty.desc')}
                  action={
                    <div className="mt-1 flex flex-wrap justify-center gap-1.5">
                      <Button size="sm" variant="primary" icon={Plus} onClick={() => addAt(0)}>
                        {t('anim.empty.add')}
                      </Button>
                      <Button
                        size="sm"
                        icon={ZoomIn}
                        onClick={doZoomDive}
                        disabled={!!diveDisabled}
                        title={diveDisabled || t('anim.diveHint')}
                      >
                        {t('anim.dive')}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => navigate('/studio')}>
                        {t('anim.empty.studio')}
                      </Button>
                    </div>
                  }
                />
              </div>
            )}
          </div>

          <div className="flex min-h-[26px] shrink-0 flex-wrap items-center gap-x-4 gap-y-0.5 border-t border-ff-line bg-ff-panel px-2 py-1 font-mono text-[10px]">
            <span className="font-sans text-[10px] uppercase tracking-[0.08em] text-ff-mute">
              {t('anim.atPlayhead')}
            </span>
            {interpError ? <span className="text-ff-err">{interpError}</span> : null}
            {!interpError && summary.length
              ? summary.map(([k, v]) => (
                  <span key={k} className="text-ff-dim">
                    <span className="text-ff-mute">{k}</span> {v}
                  </span>
                ))
              : null}
            {!hasKeys ? <span className="text-ff-mute">—</span> : null}
          </div>

          <div className="shrink-0 border-t border-ff-line bg-ff-panel">
            <Transport
              t={t}
              time={time}
              duration={duration}
              fps={fps}
              playing={playing}
              loop={loop}
              buffering={buffering}
              disabled={!hasKeys}
              maxFrames={maxFrames}
              hasPrevKey={keyframes.some((k) => k.time < time - 1e-9)}
              hasNextKey={keyframes.some((k) => k.time > time + 1e-9)}
              onPlay={togglePlay}
              onStop={() => seek(0)}
              onStart={() => seek(0)}
              onEnd={() => seek(endTime)}
              onStep={(d) => seek(time + d / fps)}
              onKey={jumpKey}
              onLoop={setLoop}
              onDuration={(v) => setAnimation({ duration: v })}
              onFps={(v) => setAnimation({ fps: Math.round(v) })}
            />
            <Timeline
              keyframes={keyframes}
              duration={duration}
              fps={fps}
              time={time}
              selected={selected}
              t={t}
              onSeek={seek}
              onSelect={setSelected}
              onMove={onMove}
              onDelete={onDelete}
              onAddAt={addAt}
            />
            {hasKeys ? (
              <ThumbStrip
                keyframes={keyframes}
                duration={duration}
                fps={fps}
                count={8}
                current={time}
                onSeek={seek}
                t={t}
              />
            ) : (
              <p className="px-2 py-2 text-[10.5px] text-ff-mute">{t('anim.timelineHint')}</p>
            )}
          </div>
        </div>

        <aside className="ff-scroll flex max-h-[50vh] shrink-0 flex-col overflow-y-auto border-t border-ff-line bg-ff-panel lg:max-h-none lg:w-[296px] lg:border-l lg:border-t-0">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'kf', label: t('anim.tab.keyframe') },
              { value: 'export', label: t('anim.tab.export') }
            ]}
          />
          {tab === 'kf' ? (
            <KeyframeInspector
              keyframes={keyframes}
              selected={selected}
              t={t}
              fractalName={fractalName}
              onSelect={(i) => {
                setSelected(i);
                seek(keyframes[i].time);
              }}
              onTime={onTimeEdit}
              onEasing={onEasing}
              onApply={onApply}
              onUpdate={onUpdate}
              onDelete={onDelete}
            />
          ) : (
            <ExportPanel
              t={t}
              keyframes={keyframes}
              duration={duration}
              fps={fps}
              formats={formats}
              maxFrames={maxFrames}
              exportJob={exportJob}
            />
          )}
        </aside>
      </div>
    </div>
  );
}
