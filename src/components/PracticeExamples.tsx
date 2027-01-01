import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CirclePlay, X } from 'lucide-react';

import breathVideo from '../../practice/articulation/breathing.mp4';
import breathPoster from '../../practice/articulation/breathing.jpg';
import vowelVideo from '../../practice/articulation/vowels.mp4';
import vowelPoster from '../../practice/articulation/u.jpg';
import { pianoSynth } from '@/audio/pianoSynth';

const examples = {
  breath: {
    label: '腹部怎么用？跟练 20 秒',
    title: '先发「嘶」，再轻唱「呜」',
    poster: breathPoster,
    video: breathVideo,
    description: '一手放在身体侧面的肋骨下缘，另一手轻贴肚脐上方。手掌只感受动作，不用往里按。',
  },
  vowel: {
    label: '看「呜、啊」口形',
    title: '从「呜」到「啊」',
    poster: vowelPoster,
    video: vowelVideo,
    description: '先看左侧，嘴唇从拢圆到放松，下巴自然放下。再看中间的舌面怎样降低。右侧的声带动作已放慢。',
  },
};

type Example = keyof typeof examples;

function ExampleDialog({ kind, onClose }: { kind: Example; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const titleId = useId();
  const [error, setError] = useState(false);
  const item = examples[kind];

  useEffect(() => {
    const dialog = dialogRef.current!;
    const player = videoRef.current!;
    dialog.showModal();
    const pauseWhenHidden = () => { if (document.hidden) player.pause(); };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => {
      document.removeEventListener('visibilitychange', pauseWhenHidden);
      player.pause();
      dialog.close();
    };
  }, []);

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={(event) => { if (!event.currentTarget.open) onClose(); }}
      className="m-auto max-h-[94dvh] w-[min(94vw,42rem)] max-w-none overflow-y-auto overscroll-contain rounded-2xl border border-slate-700 bg-slate-900 p-0 text-slate-100 backdrop:bg-slate-950/85"
    >
      <div className="flex items-center justify-between gap-2 px-4 pt-2">
        <h2 id={titleId} className="text-base font-semibold">{item.title}</h2>
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-slate-800"
          aria-label="关闭示范" onClick={() => dialogRef.current?.close()}>
          <X className="size-5" />
        </button>
      </div>
      <p className="px-4 pb-3 text-sm leading-relaxed text-slate-300">{item.description}</p>
      <video ref={videoRef} className="max-h-[50dvh] w-full bg-slate-950"
        aria-label={item.title} playsInline controls preload="metadata" poster={item.poster}
        src={item.video} onError={() => setError(true)} />
      {error && <p role="alert" className="px-4 pt-3 text-sm text-amber-200">视频暂时无法播放，可以照着文字试一次。</p>}
      <div className="space-y-3 p-4 text-sm leading-relaxed">
        {kind === 'breath' ? (
          <>
            <p>轻吸一口气，让手掌微微向外。呼气时轻发「嘶——」，感受手掌慢慢回落。换口气，再用同样的力度发「呜——」。</p>
            <details>
              <summary className="cursor-pointer text-emerald-300">没感觉，或一发声就没气？</summary>
              <p className="pt-2 text-slate-300">先像平时一样呼吸，留意手掌最细微的移动。试着把「嘶」放轻、缩短到一秒，再换成「呜」。只听声音是否轻松连贯，不比肚子动得多大。</p>
            </details>
            <p className="text-xs text-slate-400">按自己的节奏练，不憋气、不猛收腹。不舒服就停下来，恢复自然呼吸。</p>
          </>
        ) : <p>双唇轻轻拢圆发「呜」，慢慢张口发「啊」。音量保持轻松，按自己的音高试就好。</p>}
        <button type="button" className="min-h-11 w-full rounded-xl bg-emerald-400 font-semibold text-slate-950"
          onClick={() => dialogRef.current?.close()}>返回练习</button>
      </div>
    </dialog>,
    document.body,
  );
}

export function PracticeExamples() {
  const [active, setActive] = useState<Example | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-x-4">
      {(['breath', 'vowel'] as const).map((kind) => (
        <button type="button" key={kind} aria-haspopup="dialog"
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-medium text-emerald-300 hover:underline"
          onClick={() => { pianoSynth.stopSequence(); setActive(kind); }}>
          <CirclePlay className="size-4 shrink-0" />{examples[kind].label}
        </button>
      ))}
      {active && <ExampleDialog kind={active} onClose={() => setActive(null)} />}
    </div>
  );
}
