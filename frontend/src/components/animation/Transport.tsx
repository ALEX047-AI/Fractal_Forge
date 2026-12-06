/** Transport bar: jump/step/play/stop/loop, timecode, duration and fps. */
import {
  ChevronFirst,
  ChevronLast,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Square,
  StepBack,
  StepForward
} from 'lucide-react';
import { IconButton, NumberInput } from '../ui';
import { formatTime, formatTimecode, frameCount, frameIndex } from './timelineMath';
import type { Translate } from '../../lib/i18n';

type T = Translate;

interface Props {
  t: T;
  time: number;
  duration: number;
  fps: number;
  playing: boolean;
  loop: boolean;
  buffering: boolean;
  disabled: boolean;
  maxFrames: number;
  hasPrevKey: boolean;
  hasNextKey: boolean;
  onPlay: () => void;
  onStop: () => void;
  onStart: () => void;
  onEnd: () => void;
  onStep: (dir: -1 | 1) => void;
  onKey: (dir: -1 | 1) => void;
  onLoop: (v: boolean) => void;
  onDuration: (v: number) => void;
  onFps: (v: number) => void;
}

export default function Transport(p: Props) {
  const { t } = p;
  const total = frameCount(p.duration, p.fps);
  const tooMany = total > p.maxFrames;
  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-1 border-b border-ff-line px-2 py-1">
      <IconButton icon={ChevronFirst} label={t('anim.tr.start')} onClick={p.onStart} disabled={p.disabled} />
      <IconButton
        icon={SkipBack}
        label={t('anim.tr.prevKey')}
        onClick={() => p.onKey(-1)}
        disabled={p.disabled || !p.hasPrevKey}
      />
      <IconButton icon={StepBack} label={t('anim.tr.prevFrame')} onClick={() => p.onStep(-1)} disabled={p.disabled} />
      <button
        type="button"
        onClick={p.onPlay}
        disabled={p.disabled}
        title={`${p.playing ? t('common.pause') : t('common.play')} (Space)`}
        aria-label={p.playing ? t('common.pause') : t('common.play')}
        className="inline-flex h-7 w-9 items-center justify-center rounded-[3px] bg-ff-accent text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {p.playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
      <IconButton icon={Square} label={t('anim.tr.stop')} onClick={p.onStop} disabled={p.disabled} />
      <IconButton icon={StepForward} label={t('anim.tr.nextFrame')} onClick={() => p.onStep(1)} disabled={p.disabled} />
      <IconButton
        icon={SkipForward}
        label={t('anim.tr.nextKey')}
        onClick={() => p.onKey(1)}
        disabled={p.disabled || !p.hasNextKey}
      />
      <IconButton icon={ChevronLast} label={t('anim.tr.end')} onClick={p.onEnd} disabled={p.disabled} />
      <IconButton icon={Repeat} label={t('anim.tr.loop')} active={p.loop} onClick={() => p.onLoop(!p.loop)} />

      <div className="ml-1 flex items-baseline gap-2 border-l border-ff-line pl-2.5 font-mono tabular-nums">
        <span className="text-[13px] text-ff-ink">{formatTime(p.time, 3)}</span>
        <span className="text-[10px] text-ff-mute" title={t('anim.tr.timecode')}>
          {formatTimecode(p.time, p.fps)}
        </span>
        <span className="text-[10px] text-ff-mute">
          {t('anim.frame')} {Math.min(frameIndex(p.time, p.fps), total - 1) + 1}/{total}
        </span>
        {p.buffering ? <span className="ff-pulse text-[10px] text-ff-warn">{t('anim.buffering')}</span> : null}
      </div>

      <div className="ml-auto flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5">
          <span className="whitespace-nowrap text-[10.5px] text-ff-mute">{t('anim.duration')}</span>
          <span className="block w-[60px]">
            <NumberInput
              ariaLabel={t('anim.duration')}
              value={p.duration}
              min={0.1}
              max={600}
              step={0.5}
              onChange={p.onDuration}
            />
          </span>
        </label>
        <label className="flex items-center gap-1.5">
          <span className="whitespace-nowrap text-[10.5px] text-ff-mute">{t('anim.fps')}</span>
          <span className="block w-[44px]">
            <NumberInput ariaLabel={t('anim.fps')} value={p.fps} min={1} max={60} step={1} integer onChange={p.onFps} />
          </span>
        </label>
        <span
          className={`font-mono text-[10px] ${tooMany ? 'text-ff-err' : 'text-ff-mute'}`}
          title={tooMany ? t('anim.tooManyFrames', { max: p.maxFrames }) : undefined}
        >
          {t('anim.framesTotal', { n: total })}
        </span>
      </div>
    </div>
  );
}
