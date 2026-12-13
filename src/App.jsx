import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ExperienceCanvas from './scenes/ExperienceCanvas.jsx';
import WishMessageOverlay from './components/WishMessageOverlay.jsx';
import { AudioManager } from './components/AudioManager.js';
import { BreathDetector } from './components/BreathDetector.js';
import { SITE_CONTENT as content } from './config/content.js';
import { BREATH_DEFAULTS } from './config/audioConfig.js';

const STAGGER_EXTINGUISH_MS = [0, 180, 350, 540, 730];
const CUT_DRAG_DISTANCE_PX = 105;
const CUT_COMPLETION_THRESHOLD = 0.72;

export default function App() {
  const [stage, setStage] = useState('intro'); // 'intro' | 'candles' | 'wish_pause' | 'message' | 'cutting' | 'celebration'
  const [cakeReady, setCakeReady] = useState(false);

  // Audio controls
  const audioRef = useRef(null);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.75);

  // Candles & breath detection
  const [litStates, setLitStates] = useState([true, true, true, true, true]);
  const [windStrength, setWindStrength] = useState(0);
  const [micStatus, setMicStatus] = useState('idle');
  const [breathLevel, setBreathLevel] = useState(0);
  const [sensitivity, setSensitivity] = useState(BREATH_DEFAULTS.sensitivity);
  const [showTuning, setShowTuning] = useState(false);
  const breathDetectorRef = useRef(null);
  const blowStartedRef = useRef(false);

  // 5-State Cake Cutting Ceremony:
  // 'intact' | 'pickup' | 'cutting' | 'separating' | 'served'
  const [ceremonyState, setCeremonyState] = useState('intact');
  const [activeCutIndex, setActiveCutIndex] = useState(1);
  const [cutProgress, setCutProgress] = useState(0);
  const [isCakeSplit, setIsCakeSplit] = useState(false);

  const dragStartYRef = useRef(null);
  const cutTransitionLockRef = useRef(false);
  const latestCutProgressRef = useRef(0);

  if (!audioRef.current) {
    audioRef.current = new AudioManager();
  }

  useEffect(() => {
    return () => {
      breathDetectorRef.current?.stop();
      audioRef.current?.dispose();
    };
  }, []);

  const handleCakeLoaded = useCallback(() => {
    setCakeReady(true);
  }, []);

  const twilightTarget = useMemo(() => {
    switch (stage) {
      case 'intro':
        return 0.08;
      case 'candles':
        return 0.16;
      case 'wish_pause':
        return 0.58;
      case 'message':
      case 'cutting':
      case 'celebration':
        return 0.78;
      default:
        return 0.14;
    }
  }, [stage]);

  const triggerExtinguishSequence = useCallback(() => {
    if (blowStartedRef.current) return;
    blowStartedRef.current = true;

    breathDetectorRef.current?.stop();
    setWindStrength(0.95);

    STAGGER_EXTINGUISH_MS.forEach((delay, idx) => {
      window.setTimeout(() => {
        audioRef.current?.playExtinguishWhoosh(0);
        setLitStates((prev) => {
          const next = [...prev];
          next[idx] = false;
          return next;
        });
      }, delay + 220);
    });

    const lastDelay = STAGGER_EXTINGUISH_MS[STAGGER_EXTINGUISH_MS.length - 1] + 280;
    window.setTimeout(() => {
      setWindStrength(0);
      audioRef.current?.fadeOutCandles();
      setStage('wish_pause');
    }, lastDelay);

    window.setTimeout(() => {
      setStage('message');
    }, lastDelay + (content.cinematicPauseMs ?? 2200));
  }, []);

  const startMicrophone = useCallback(async () => {
    if (breathDetectorRef.current) {
      breathDetectorRef.current.stop();
    }
    const detector = new BreathDetector({
      sensitivity,
      onLevel: (lvl) => {
        setBreathLevel(lvl);
        if (!blowStartedRef.current) {
          setWindStrength(lvl * 0.72);
        }
      },
      onBlowDetected: () => {
        triggerExtinguishSequence();
      },
      onStatusChange: (status) => {
        setMicStatus(status);
      },
    });
    breathDetectorRef.current = detector;
    await detector.start();
  }, [sensitivity, triggerExtinguishSequence]);

  const handleEnterGarden = useCallback(async () => {
    await audioRef.current?.initAndStart();
    setStage('candles');
    startMicrophone();
  }, [startMicrophone]);

  const handleSensitivityChange = useCallback((val) => {
    const num = Number(val);
    setSensitivity(num);
    breathDetectorRef.current?.setSensitivity(num);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleVolumeChange = useCallback(
    (e) => {
      const val = Number(e.target.value);
      setVolume(val);
      audioRef.current?.setVolume(val);
      if (val > 0 && muted) {
        setMuted(false);
        audioRef.current?.setMuted(false);
      }
    },
    [muted]
  );

  // Enter STATE 1 — CAKE INTACT
  const handleProceedToCutting = useCallback(() => {
    setCeremonyState('intact');
    setActiveCutIndex(1);
    setCutProgress(0);
    latestCutProgressRef.current = 0;
    setIsCakeSplit(false);
    setStage('cutting');
  }, []);

  // STATE 2 — KNIFE PICKUP
  const handleKnifePickup = useCallback(() => {
    if (ceremonyState !== 'intact') return;
    audioRef.current?.playBirthdaySong();
    setCeremonyState('pickup');
  }, [ceremonyState]);

  // Transition into STATE 3 — DELIBERATE DRAG/SWIPE CUTTING
  const handlePickupReady = useCallback(() => {
    setActiveCutIndex(1);
    setCutProgress(0);
    latestCutProgressRef.current = 0;
    setCeremonyState('cutting');
  }, []);

  const handleCutPointerDown = useCallback(
    (e) => {
      if (ceremonyState !== 'cutting' || cutTransitionLockRef.current) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      dragStartYRef.current = e.clientY;
    },
    [ceremonyState]
  );

  const handleCutPointerMove = useCallback(
    (e) => {
      if (
        ceremonyState !== 'cutting' ||
        cutTransitionLockRef.current ||
        dragStartYRef.current === null
      ) {
        return;
      }
      const deltaY = Math.max(0, e.clientY - dragStartYRef.current);
      const progress = Math.min(1, deltaY / CUT_DRAG_DISTANCE_PX);
      latestCutProgressRef.current = progress;
      setCutProgress(progress);
    },
    [ceremonyState]
  );

  const handleCutPointerEnd = useCallback(() => {
    if (
      ceremonyState !== 'cutting' ||
      cutTransitionLockRef.current ||
      dragStartYRef.current === null
    ) {
      return;
    }
    dragStartYRef.current = null;
    const progress = latestCutProgressRef.current;

    if (progress >= CUT_COMPLETION_THRESHOLD) {
      latestCutProgressRef.current = 1;
      setCutProgress(1);

      if (activeCutIndex === 1) {
        cutTransitionLockRef.current = true;
        window.setTimeout(() => {
          setActiveCutIndex(2);
          latestCutProgressRef.current = 0;
          setCutProgress(0);
          window.setTimeout(() => {
            cutTransitionLockRef.current = false;
          }, 980);
        }, 220);
      } else {
        setIsCakeSplit(true);
        setCeremonyState('separating');
      }
    } else {
      latestCutProgressRef.current = 0;
      setCutProgress(0);
    }
  }, [ceremonyState, activeCutIndex]);

  const handleServeComplete = useCallback(() => {
    setCeremonyState('served');
    setStage('celebration');
  }, []);

  const isTwilight =
    stage === 'wish_pause' ||
    stage === 'message' ||
    stage === 'cutting' ||
    stage === 'celebration';

  return (
    <div className="experience-shell">
      <div className="garden-backdrop" aria-hidden="true">
        <img
          src="/textures/garden-bg.png"
          alt=""
          className={`garden-backdrop__img ${isTwilight ? 'garden-backdrop__img--twilight' : ''}`}
        />
        <div
          className={`garden-backdrop__vignette ${isTwilight ? 'garden-backdrop__vignette--twilight' : ''}`}
        />
      </div>

      <div className="canvas-layer">
        <ExperienceCanvas
          stage={stage}
          onCakeLoaded={handleCakeLoaded}
          twilightTarget={twilightTarget}
          litStates={litStates}
          windStrength={windStrength}
          ceremonyState={ceremonyState}
          activeCutIndex={activeCutIndex}
          cutProgress={cutProgress}
          isCakeSplit={isCakeSplit}
          onKnifePickup={handleKnifePickup}
          onPickupReady={handlePickupReady}
          onServeComplete={handleServeComplete}
        />
      </div>

      {stage === 'cutting' && ceremonyState === 'cutting' && (
        <div
          className="cut-gesture-layer"
          onPointerDown={handleCutPointerDown}
          onPointerMove={handleCutPointerMove}
          onPointerUp={handleCutPointerEnd}
          onPointerCancel={handleCutPointerEnd}
          aria-label="Drag downward across the cake to slice"
        />
      )}

      <div className="ui-layer">
        <header className="top-hud">
          <div className="brand-mark">
            <span className="brand-mark__eyebrow">{content.brandEyebrow}</span>
            <h1 className="brand-mark__title">{content.brandTitle}</h1>
          </div>

          {stage !== 'intro' && (
            <div className="hud-controls ui-interactive">
              <div className="volume-slider-wrap">
                <input
                  type="range"
                  className="volume-slider"
                  min="0"
                  max="1"
                  step="0.02"
                  value={muted ? 0 : volume}
                  onChange={handleVolumeChange}
                  aria-label="Master volume"
                />
              </div>
              <button
                type="button"
                className="minimal-icon-btn"
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              >
                {muted ? 'Muted' : 'Sound'}
              </button>
            </div>
          )}
        </header>

        <div className="bottom-dock">
          {stage === 'candles' && (
            <div className="editorial-cue ui-interactive">
              <p className="editorial-cue__line">{content.candlesPrompt}</p>

              {micStatus === 'listening' && (
                <div className="hairline-meter" aria-hidden="true">
                  <div
                    className="hairline-meter__fill"
                    style={{ width: `${Math.round(breathLevel * 100)}%` }}
                  />
                </div>
              )}

              <div className="editorial-actions">
                <button
                  type="button"
                  className="luxury-btn"
                  onClick={triggerExtinguishSequence}
                >
                  {content.candlesButton}
                </button>

                {micStatus === 'listening' ? (
                  <button
                    type="button"
                    className="luxury-pill"
                    onClick={() => setShowTuning((s) => !s)}
                  >
                    {showTuning ? 'Hide Tuning' : 'Mic Sensitivity'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="luxury-pill"
                    onClick={startMicrophone}
                  >
                    Enable Mic
                  </button>
                )}
              </div>

              {showTuning && micStatus === 'listening' && (
                <div className="sensitivity-row">
                  <span>Quiet</span>
                  <input
                    type="range"
                    min="0.15"
                    max="0.95"
                    step="0.05"
                    value={sensitivity}
                    onChange={(e) => handleSensitivityChange(e.target.value)}
                    aria-label="Microphone breath sensitivity"
                  />
                  <span>Sensitive</span>
                </div>
              )}
            </div>
          )}

          {stage === 'cutting' && (
            <div className="editorial-cue ui-interactive">
              {ceremonyState === 'intact' && (
                <>
                  <p className="editorial-cue__line">{content.cuttingIdlePrompt}</p>
                  <div className="editorial-actions">
                    <button type="button" className="luxury-btn" onClick={handleKnifePickup}>
                      {content.cuttingIdleButton}
                    </button>
                  </div>
                </>
              )}

              {ceremonyState === 'pickup' && (
                <p className="editorial-cue__line">{content.cuttingPickupPrompt}</p>
              )}

              {ceremonyState === 'cutting' && (
                <>
                  <p className="editorial-cue__line">
                    {activeCutIndex === 1
                      ? content.cuttingDrag1Prompt
                      : content.cuttingDrag2Prompt}
                  </p>
                  <div className="hairline-meter" aria-hidden="true">
                    <div
                      className="hairline-meter__fill"
                      style={{ width: `${Math.round(cutProgress * 100)}%` }}
                    />
                  </div>
                </>
              )}

              {ceremonyState === 'separating' && (
                <p className="editorial-cue__line">{content.cuttingServingPrompt}</p>
              )}
            </div>
          )}

          {stage === 'celebration' && (
            <div className="editorial-cue ui-interactive">
              <div className="editorial-cue__title">{content.celebrationTitle}</div>
              <p className="editorial-cue__line">{content.celebrationSubtitle}</p>
              <div className="editorial-actions">
                <button type="button" className="luxury-pill" onClick={() => setStage('message')}>
                  {content.celebrationReplayButton}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <WishMessageOverlay
        visible={stage === 'message'}
        content={content}
        onContinue={handleProceedToCutting}
      />

      <div className={`intro-curtain ${stage !== 'intro' ? 'intro-curtain--hidden' : ''}`}>
        <div className="intro-editorial">
          <p className="intro-editorial__date">{content.introEyebrow}</p>
          <h2 className="intro-editorial__title">{content.introTitle}</h2>
          <p className="intro-editorial__subtitle">{content.introSubtitle}</p>
          <button
            type="button"
            className="luxury-btn"
            disabled={!cakeReady}
            onClick={handleEnterGarden}
          >
            {cakeReady ? content.introButton : 'Preparing…'}
          </button>
        </div>
      </div>
    </div>
  );
}
