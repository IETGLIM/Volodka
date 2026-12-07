import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { PROLOGUE_PERFECTION } from './prologuePerfectionConstants';
import { audioEngine } from '@/engine/AudioEngine';

type FilmScene = {
  id: string;
  place: string;
  time: string;
  line: string;
  accent: string;
};

const SCENES: FilmScene[] = [
  {
    id: 'city',
    place: 'ГОРОД',
    time: '06:41 · ДОЖДЬ',
    line: '06:41. Дождь смывает с улиц вчерашний день. В одном окне до сих пор горит свет.',
    accent: '#8bb6c7',
  },
  {
    id: 'room',
    place: 'КОМНАТА ВОЛОДЬКИ',
    time: '06:47 · ТИШИНА',
    line: 'Володька уснул за компьютером. Кофе остыл. На мониторе: «Скоро синк. Необходимо присутствие».',
    accent: '#d8ad72',
  },
  {
    id: 'corridor',
    place: 'ДОМ · КОРИДОР',
    time: 'ЗА ТОНКОЙ СТЕНОЙ',
    line: 'За дверью просыпается дом: лифт, шаги, чужие голоса. У каждого здесь своё утро.',
    accent: '#b8a4c9',
  },
  {
    id: 'signal',
    place: 'НЕИЗВЕСТНЫЙ УЗЕЛ',
    time: 'ВХОДЯЩИЙ СИГНАЛ',
    line: 'Терминал подаёт короткий сигнал. Обычный рабочий день начинается раньше, чем Володька открывает глаза.',
    accent: '#72d9c2',
  },
];


function RainAtmosphere({ sceneId }: { sceneId: string }) {
  if (sceneId !== 'city' && sceneId !== 'room') return null;
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden>
      {Array.from({ length: 42 }, (_, i) => {
        const left = (i * 37.7) % 100;
        const delay = (i * 0.173) % 2.8;
        const duration = 1.1 + ((i * 13) % 10) / 10;
        return (
          <motion.span
            key={i}
            className="absolute top-[-18%] w-px h-10 bg-gradient-to-b from-transparent via-slate-200/30 to-transparent"
            style={{ left: String(left) + '%', opacity: 0.16 + (i % 4) * 0.035 }}
            animate={{ y: ['0vh', '125vh'], x: [0, -28] }}
            transition={{ duration, delay, repeat: Infinity, ease: 'linear' }}
          />
        );
      })}
    </div>
  );
}

function SceneArtwork({ sceneId }: { sceneId: string }) {
  if (sceneId === 'city') {
    return (
      <svg viewBox="0 0 1200 680" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="citySky" x2="0" y2="1"><stop stopColor="#111d2a" /><stop offset=".58" stopColor="#344958" /><stop offset="1" stopColor="#c08c69" /></linearGradient>
          <linearGradient id="cityWet" x2="0" y2="1"><stop stopColor="#263c4b" /><stop offset="1" stopColor="#080d15" /></linearGradient>
          <radialGradient id="cityGlow"><stop stopColor="#e9b17b" stopOpacity=".75" /><stop offset="1" stopColor="#e9b17b" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="1200" height="680" fill="url(#citySky)" />
        <circle cx="850" cy="265" r="220" fill="url(#cityGlow)" />
        <path d="M0 400 0 300 90 300 90 245 170 245 170 350 245 350 245 210 335 210 335 360 420 360 420 260 500 260 500 390 590 390 590 230 680 230 680 365 770 365 770 185 870 185 870 355 970 355 970 245 1060 245 1060 380 1200 380 1200 680 0 680Z" fill="#172532" />
        <path d="M0 490 1200 430 1200 680 0 680Z" fill="url(#cityWet)" />
        {Array.from({ length: 34 }, (_, i) => <rect key={i} x={(i * 83) % 1160 + 10} y={250 + (i % 5) * 35} width="12" height="23" fill={i % 4 === 0 ? '#e5b47e' : '#9ac2ce'} opacity={i % 4 === 0 ? '.72' : '.22'} />)}
        {Array.from({ length: 22 }, (_, i) => <path key={i} d={`M${(i * 61) % 1200} ${80 + (i % 4) * 20} l-24 110`} stroke="#b9d4df" strokeOpacity=".22" strokeWidth="2" />)}
        <path d="M0 560 Q300 520 600 570 T1200 545" stroke="#9bbac6" strokeOpacity=".2" strokeWidth="3" fill="none" />
        <path d="M0 430 L1200 390" stroke="#9bbac6" strokeOpacity=".12" strokeWidth="2" />
        <path d="M70 470 H310 L355 482 H40Z M880 455 H1120 L1160 466 H850Z" fill="#e6b987" opacity=".12" />
        <path d="M0 600 Q220 565 420 605 T850 600 T1200 590" stroke="#c2d8df" strokeOpacity=".12" strokeWidth="7" fill="none" />
      </svg>
    );
  }
  if (sceneId === 'room') {
    return (
      <svg viewBox="0 0 1200 680" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="roomWall" x2="0" y2="1"><stop stopColor="#27313a" /><stop offset="1" stopColor="#090d12" /></linearGradient>
          <radialGradient id="monitorGlow"><stop stopColor="#5cc9b2" stopOpacity=".65" /><stop offset="1" stopColor="#5cc9b2" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="1200" height="680" fill="url(#roomWall)" />
        <rect x="60" y="70" width="370" height="360" fill="#101b25" stroke="#647987" strokeOpacity=".35" strokeWidth="8" />
        <path d="M245 70 V430 M60 245 H430" stroke="#78909b" strokeOpacity=".35" strokeWidth="5" />
        <path d="M60 360 Q210 290 430 350 V430 H60Z" fill="#9bb5bd" opacity=".12" />
        <ellipse cx="820" cy="350" rx="360" ry="250" fill="url(#monitorGlow)" />
        <path d="M500 440 H1130 V490 H500Z" fill="#342b25" />
        <path d="M560 490 V620 M1080 490 V620" stroke="#17191d" strokeWidth="28" />
        <rect x="670" y="280" width="185" height="125" rx="8" fill="#090f13" stroke="#879b9b" strokeOpacity=".55" strokeWidth="8" />
        <rect x="685" y="295" width="155" height="95" fill="#183d42" />
        <path d="M700 350 l25 -20 20 12 34 -35 42 21" stroke="#8ff1d7" strokeWidth="4" fill="none" opacity=".8" />
        <rect x="880" y="300" width="150" height="105" rx="7" fill="#090f13" stroke="#879b9b" strokeOpacity=".4" strokeWidth="7" />
        <rect x="892" y="312" width="126" height="80" fill="#162e38" />
        <path d="M0 570 Q260 510 500 590 T1200 560 V680 H0Z" fill="#080b10" />
        <path d="M140 525 Q220 480 340 530 L390 600 H100Z" fill="#111820" />
        <path d="M190 505 Q245 470 305 515 L330 555 H170Z" fill="#65717a" opacity=".28" />
        <path d="M115 535 Q185 485 275 520 L350 585 H80Z" fill="#10151d" stroke="#69717b" strokeOpacity=".22" strokeWidth="5" />
        <path d="M160 525 Q205 488 260 516 L300 550 H140Z" fill="#8d969b" opacity=".3" />
        <ellipse cx="222" cy="510" rx="31" ry="25" fill="#8e7567" opacity=".45" />
        <path d="M188 510 Q196 474 235 482 Q264 486 258 516 Q235 498 188 510Z" fill="#17191e" />
        <path d="M510 440 H1130" stroke="#c39b72" strokeOpacity=".28" strokeWidth="3" />
        <rect x="715" y="410" width="42" height="7" fill="#d7ad78" opacity=".65" />
        <circle cx="540" cy="470" r="35" fill="#b68e6d" opacity=".18" />
      </svg>
    );
  }
  if (sceneId === 'corridor') {
    return (
      <svg viewBox="0 0 1200 680" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="hall" x2="0" y2="1"><stop stopColor="#33303a" /><stop offset="1" stopColor="#090a10" /></linearGradient>
          <radialGradient id="hallLamp"><stop stopColor="#d7a96d" stopOpacity=".7" /><stop offset="1" stopColor="#d7a96d" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="1200" height="680" fill="url(#hall)" />
        <path d="M0 0 H1200 L780 270 H420Z" fill="#55515a" opacity=".18" />
        <path d="M0 680 L420 270 H780 L1200 680Z" fill="#17161e" />
        <path d="M0 0 L420 270 V680 H0Z" fill="#25232b" />
        <path d="M1200 0 L780 270 V680 H1200Z" fill="#1b1a22" />
        <path d="M420 270 H780 V680 H420Z" fill="#090b11" stroke="#7d7779" strokeOpacity=".24" strokeWidth="5" />
        <rect x="490" y="325" width="220" height="355" fill="#302b2d" stroke="#a18b79" strokeOpacity=".35" strokeWidth="7" />
        <circle cx="680" cy="510" r="7" fill="#d5ad78" />
        <ellipse cx="600" cy="175" rx="280" ry="210" fill="url(#hallLamp)" />
        <path d="M510 130 H690 L730 180 H470Z" fill="#caa878" opacity=".4" />
        <path d="M70 200 H340 V610 H70Z" fill="#10121a" stroke="#7e7880" strokeOpacity=".25" strokeWidth="6" />
        <path d="M95 230 H315 M95 270 H315" stroke="#bcae9c" strokeOpacity=".2" strokeWidth="4" />
        <path d="M0 630 L420 470 M1200 630 L780 470" stroke="#bcae9c" strokeOpacity=".14" strokeWidth="3" />
        <path d="M470 678 H730 L680 660 H520Z" fill="#d6a86e" opacity=".22" />
        <path d="M500 675 V620 M700 675 V620" stroke="#a68b70" strokeOpacity=".18" strokeWidth="3" />
        <rect x="0" y="0" width="1200" height="680" fill="none" stroke="#d0b38c" strokeOpacity=".06" strokeWidth="18" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 1200 680" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
      <defs>
        <linearGradient id="nodeDark" x2="0" y2="1"><stop stopColor="#102b31" /><stop offset="1" stopColor="#03080d" /></linearGradient>
        <radialGradient id="nodeCore"><stop stopColor="#75e8d0" stopOpacity=".75" /><stop offset="1" stopColor="#2b9e91" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="1200" height="680" fill="url(#nodeDark)" />
      <ellipse cx="600" cy="320" rx="330" ry="270" fill="url(#nodeCore)" />
      {Array.from({ length: 9 }, (_, i) => <g key={i}><rect x={70 + i * 132} y="115" width="82" height="460" rx="5" fill="#10242a" stroke="#4d7776" strokeOpacity=".4" strokeWidth="4" /><path d={`M${82 + i * 132} 165 H${140 + i * 132} M${82 + i * 132} 220 H${140 + i * 132} M${82 + i * 132} 275 H${140 + i * 132}`} stroke="#73dfca" strokeOpacity=".4" strokeWidth="5" /><circle cx={111 + i * 132} cy="520" r="5" fill="#7ef3d7" opacity=".7" /></g>)}
      <path d="M0 590 H1200" stroke="#5edbc5" strokeOpacity=".35" strokeWidth="3" />
      <path d="M600 0 V680 M0 340 H1200" stroke="#5edbc5" strokeOpacity=".08" strokeWidth="2" />
      <circle cx="600" cy="340" r="120" fill="none" stroke="#9af5e2" strokeOpacity=".5" strokeWidth="2" />
      <circle cx="600" cy="340" r="180" fill="none" stroke="#9af5e2" strokeOpacity=".18" strokeWidth="2" strokeDasharray="9 16" />
      <path d="M390 340 H810 M600 130 V550" stroke="#9af5e2" strokeOpacity=".18" strokeWidth="1" />
      <circle cx="600" cy="340" r="18" fill="none" stroke="#b4fff0" strokeOpacity=".75" strokeWidth="2" />
    </svg>
  );
}

export function PrologueFilm({ onComplete, reducedMotion }: { onComplete: () => void; reducedMotion: boolean }) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const scene = SCENES[sceneIndex];
  const shotDurationMs = reducedMotion ? 1800 : PROLOGUE_PERFECTION.filmDurationMs / SCENES.length;

  useEffect(() => {
    if (scene.id === 'signal') {
      try {
        audioEngine.playSfx('notify');
      } catch {
        // Audio can remain unavailable until the browser accepts playback.
      }
    }
  }, [scene.id]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (sceneIndex >= SCENES.length - 1) onComplete();
      else setSceneIndex((index) => index + 1);
    }, shotDurationMs);
    return () => clearTimeout(timer);
  }, [sceneIndex, shotDurationMs, onComplete]);

  return (
    <div data-testid="prologue-film" className="absolute inset-0 overflow-hidden bg-[#05080d]" aria-label="Кинематографический пролог Volodka">
      <AnimatePresence mode="wait">
        <motion.div
          key={scene.id}
          className="absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0.15 : 0.85 }}
        >
          <motion.div
            className="absolute inset-0"
            initial={{ scale: 1.08, x: reducedMotion ? 0 : 12 }}
            animate={{ scale: reducedMotion ? 1 : 1.18, x: 0 }}
            transition={{ duration: shotDurationMs / 1000, ease: [0.45, 0, 0.55, 1] }}
          >
            <SceneArtwork sceneId={scene.id} />
          </motion.div>
          {scene.id === 'city' && (
            <img
              src="/menu/cinematic_night_plate.webp"
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-[0.32] mix-blend-screen"
              draggable={false}
            />
          )}
          <RainAtmosphere sceneId={scene.id} />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/10 to-black/20" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(0,0,0,0.65)_100%)]" />
          {scene.id === 'city' && <div className="absolute inset-0 opacity-30 bg-[linear-gradient(110deg,transparent_0%,rgba(180,220,235,0.1)_48%,transparent_52%)] animate-pulse" />}
          {scene.id === 'signal' && <motion.div className="absolute inset-0 bg-emerald-300/5 mix-blend-screen" animate={{ opacity: [0, 0.18, 0.03, 0.12, 0] }} transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }} /> }
          <div className="absolute left-[8%] right-[8%] bottom-[15%] z-10">
            <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 0.7, y: 0 }} transition={{ duration: 0.8, delay: 0.45 }} className="mb-3 font-mono text-[9px] sm:text-[10px] tracking-[0.32em] uppercase" style={{ color: scene.accent }}>
              {scene.time} <span className="mx-2 opacity-40">/</span> {scene.place}
            </motion.p>
            <motion.p initial={{ opacity: 0, y: 18, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 1, delay: 0.7 }} className="max-w-3xl font-serif text-xl sm:text-2xl md:text-4xl leading-[1.25] text-white/90 [text-shadow:0_2px_24px_rgba(0,0,0,0.9)]">
              {scene.line}
            </motion.p>
          </div>
          <div className="absolute top-[12%] left-[8%] font-mono text-[8px] tracking-[0.3em] text-white/35">VOLODKA <span className="text-white/15">/</span> ACT I</div>
          <div className="absolute top-[12%] right-[8%] font-mono text-[8px] tracking-[0.25em] text-white/35">{String(sceneIndex + 1).padStart(2, '0')} — 04</div>
        </motion.div>
      </AnimatePresence>
      <div className="absolute bottom-[8%] left-[8%] right-[8%] h-px bg-white/15">
        <motion.div className="h-full origin-left" style={{ backgroundColor: scene.accent }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: shotDurationMs / 1000, ease: 'linear' }} key={scene.id} />
      </div>
      <div className="absolute inset-x-0 top-0 h-[12%] bg-gradient-to-b from-black/70 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-[18%] bg-gradient-to-t from-black/80 to-transparent" />
    </div>
  );
}
