# Slideshow Builder

Application Electron pour créer des configurations de diaporama consommées par Remotion.

## Installation

```bash
cd slideshow-builder
npm install
npm start
```

## Utilisation

1. **Ajouter des dossiers** → bouton "+ Ajouter un dossier" (sélection multiple possible)
2. **Sélectionner les photos** → cliquer sur ✕ pour exclure, glisser-déposer pour réordonner
3. **Cliquer sur une photo** → ajouter un titre/légende, ajuster sa durée
4. **Panneau droit** → configurer transitions, Ken Burns, musique, résolution
5. **Exporter** → génère `slideshow.config.json`

---

## Composition Remotion (exemple)

Placer ce fichier dans votre projet Remotion : `src/Slideshow.tsx`

```tsx
import { AbsoluteFill, Img, Audio, interpolate, useCurrentFrame, useVideoConfig, staticFile } from 'remotion';
import config from './slideshow.config.json';

const SLIDE_FPS = config.output.fps;

function KenBurns({ src, duration, intensity, direction }: any) {
  const frame = useCurrentFrame();
  const totalFrames = duration * SLIDE_FPS;
  const progress = frame / totalFrames;

  let scale, translateX, translateY;
  const i = intensity;

  if (direction === 'in' || (direction === 'random' && parseInt(src.slice(-1), 36) % 2 === 0)) {
    scale = interpolate(progress, [0, 1], [1, i]);
    translateX = interpolate(progress, [0, 1], [0, -3]);
    translateY = interpolate(progress, [0, 1], [0, -2]);
  } else {
    scale = interpolate(progress, [0, 1], [i, 1]);
    translateX = interpolate(progress, [0, 1], [-3, 0]);
    translateY = interpolate(progress, [0, 1], [-2, 0]);
  }

  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Img
        src={src}
        style={{
          width: '100%', height: '100%',
          objectFit: 'cover',
          transform: `scale(${scale}) translate(${translateX}%, ${translateY}%)`,
          transformOrigin: 'center center',
        }}
      />
    </AbsoluteFill>
  );
}

function Caption({ text, position }: { text: string; position: string }) {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [10, 25], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const posStyles: Record<string, any> = {
    'bottom-left':   { bottom: 40, left: 40 },
    'bottom-center': { bottom: 40, left: '50%', transform: 'translateX(-50%)' },
    'bottom-right':  { bottom: 40, right: 40 },
    'top-left':      { top: 40, left: 40 },
    'center':        { top: '50%', left: '50%', transform: 'translate(-50%,-50%)' },
  };

  return (
    <div style={{
      position: 'absolute',
      ...posStyles[position],
      opacity,
      background: 'rgba(0,0,0,0.55)',
      color: '#fff',
      padding: '10px 20px',
      borderRadius: 6,
      fontSize: 36,
      fontFamily: 'system-ui, sans-serif',
      fontWeight: 600,
      backdropFilter: 'blur(4px)',
      maxWidth: '70%',
    }}>
      {text}
    </div>
  );
}

function Slide({ slide, isLast }: any) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const kb = config.animation.kenBurns;
  const transDur = config.animation.transitionDuration;
  const slideDur = slide.duration;
  const totalFrames = slideDur * fps;
  const transFrames = transDur * fps;

  // Fondu sortant
  const opacity = isLast ? 1 : interpolate(
    frame,
    [totalFrames - transFrames, totalFrames],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  return (
    <AbsoluteFill style={{ opacity }}>
      {kb.enabled ? (
        <KenBurns src={slide.path} duration={slideDur} intensity={kb.intensity} direction={kb.direction} />
      ) : (
        <AbsoluteFill>
          <Img src={slide.path} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </AbsoluteFill>
      )}
      {slide.caption && <Caption text={slide.caption} position={slide.captionPosition} />}
    </AbsoluteFill>
  );
}

export const Slideshow: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const slides = config.slides;
  const audio = config.audio;

  // Calculer quelle slide est active
  let accumulated = 0;
  let activeIdx = 0;
  let frameInSlide = 0;

  for (let i = 0; i < slides.length; i++) {
    const dur = slides[i].duration * fps;
    if (frame < accumulated + dur || i === slides.length - 1) {
      activeIdx = i;
      frameInSlide = frame - accumulated;
      break;
    }
    accumulated += dur;
  }

  const totalFrames = slides.reduce((acc, s) => acc + s.duration * fps, 0);

  return (
    <AbsoluteFill style={{ background: '#000' }}>
      {audio && (
        <Audio
          src={audio.path}
          volume={frame => {
            if (!audio.fadeOut) return audio.volume;
            return interpolate(frame, [totalFrames - fps * 3, totalFrames], [audio.volume, 0], {
              extrapolateLeft: 'clamp', extrapolateRight: 'clamp'
            });
          }}
        />
      )}
      <Slide
        key={activeIdx}
        slide={slides[activeIdx]}
        isLast={activeIdx === slides.length - 1}
      />
    </AbsoluteFill>
  );
};
```

### Root.tsx — enregistrement de la composition

```tsx
import { Composition } from 'remotion';
import { Slideshow } from './Slideshow';
import config from './slideshow.config.json';

const totalFrames = config.slides.reduce((acc: number, s: any) => acc + s.duration * config.output.fps, 0);

export const RemotionRoot: React.FC = () => (
  <Composition
    id="Slideshow"
    component={Slideshow}
    durationInFrames={totalFrames}
    fps={config.output.fps}
    width={config.output.width}
    height={config.output.height}
  />
);
```

### Rendu final

```bash
# Copier slideshow.config.json dans src/ de votre projet Remotion, puis :
npx remotion render src/index.ts Slideshow out/slideshow.mp4
```
