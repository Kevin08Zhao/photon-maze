import Phaser from 'phaser';
import { CAMPAIGN, CHAPTERS, getLevel, objectTemplate } from '../levels/campaign';
import type { LevelDefinition } from '../levels/schema';
import type { PlaceableObject, ReceiverReading } from '../optics';
import { GameSession, type SessionSnapshot } from '../game/GameSession';
import { AudioEngine } from '../game/audio/AudioEngine';
import { LabScene } from '../game/rendering/LabScene';
import {
  clearSave,
  DEFAULT_SAVE,
  loadSave,
  storeSave,
  type GameSettings,
  type LevelRecord,
  type SaveData,
} from './persistence';
import { icon } from '../ui/icons';

type View =
  'boot' | 'title' | 'levels' | 'how' | 'settings' | 'credits' | 'play' | 'campaign-complete';

const typeName = (object: PlaceableObject): string => {
  if (object.type === 'mirror') return 'Plane Mirror';
  if (object.type === 'prism') return 'Triangular Prism';
  return object.focalLength > 0 ? 'Convex Lens' : 'Concave Lens';
};

const formatTime = (milliseconds: number): string => {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export class PhotonMazeApp {
  private save: SaveData = loadSave();
  private readonly audio = new AudioEngine(this.save.settings);
  private view: View = 'boot';
  private previousView: View = 'title';
  private game: Phaser.Game | null = null;
  private session: GameSession | null = null;
  private unsubscribeSession: (() => void) | null = null;
  private timerInterval: number | null = null;
  private solveTimer: number | null = null;
  private completed = false;
  private paused = false;
  private hintIndex = 0;
  private settingsOverlay = false;
  private currentSnapshot: SessionSnapshot | null = null;

  public constructor(private readonly root: HTMLElement) {
    document.addEventListener('pointerdown', () => void this.audio.unlock(), { once: true });
    document.addEventListener('keydown', this.onKeyDown);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  public start(): void {
    this.applySettingsClasses();
    this.renderBoot();
    window.setTimeout(() => this.showTitle(), this.save.settings.reducedMotion ? 80 : 520);
  }

  private renderBoot(): void {
    this.view = 'boot';
    this.root.innerHTML = `<main class="boot-screen" aria-label="Loading Photon Maze">
      <div class="photon-mark" aria-hidden="true"><i></i><i></i><i></i></div>
      <p class="eyebrow">Optical Systems Online</p>
      <h1>Photon Maze</h1>
    </main>`;
  }

  private showTitle = (): void => {
    this.destroyGame();
    this.view = 'title';
    const completed = Object.keys(this.save.records).length;
    const continueLevel = Math.min(this.save.unlocked, 12);
    this.root.innerHTML = `<main class="title-screen screen-shell">
      <div class="title-orbit" aria-hidden="true"><span></span><span></span><span></span></div>
      <section class="title-copy">
        <p class="eyebrow">A geometric optics laboratory</p>
        <h1><span>Photon</span> Maze</h1>
        <p class="lede">Shape light. Question every angle. Make the dark answer.</p>
        <div class="title-actions">
          <button class="primary xl" data-action="play">${icon('play')} ${completed > 0 ? `Continue · Level ${continueLevel}` : 'Begin Experiment'}</button>
          <button data-action="levels">${icon('grid')} Level Select</button>
        </div>
        <div class="secondary-actions">
          <button class="quiet" data-action="how">${icon('help')} How to Play</button>
          <button class="quiet" data-action="settings">${icon('settings')} Settings</button>
          <button class="quiet" data-action="credits">Credits</button>
        </div>
      </section>
      <aside class="title-status" aria-label="Campaign status">
        <span>LAB NOTEBOOK / 01</span>
        <strong>${completed}<small>/12 experiments resolved</small></strong>
        <div class="signal-line"><i></i><i></i><i></i><i></i></div>
      </aside>
      <footer class="build-note">LOCAL PHOTONICS ARRAY · NO NETWORK LINK</footer>
    </main>`;
    this.bindCommonActions();
  };

  private showLevels = (): void => {
    this.destroyGame();
    this.view = 'levels';
    const totalStars = Object.values(this.save.records).reduce(
      (sum, record) => sum + record.stars,
      0,
    );
    const chapters = CHAPTERS.map((chapter) => {
      const levels = CAMPAIGN.filter((level) => level.chapter === chapter.id)
        .map((level) => this.levelCard(level))
        .join('');
      return `<section class="chapter-block">
        <header><span>0${chapter.id}</span><div><p class="eyebrow">Chapter ${chapter.id}</p><h2>${chapter.title}</h2><p>${chapter.subtitle}</p></div></header>
        <div class="level-grid">${levels}</div>
      </section>`;
    }).join('');
    this.root.innerHTML = `<main class="screen-shell content-screen">
      ${this.screenHeader('Experiment Index', `${totalStars} / 36 stars`)}
      <div class="chapter-list">${chapters}</div>
    </main>`;
    this.bindCommonActions();
  };

  private levelCard(level: LevelDefinition): string {
    const locked = level.order > this.save.unlocked;
    const record = this.save.records[level.id];
    const stars = [1, 2, 3]
      .map(
        (star) => `<span class="star ${record && record.stars >= star ? 'earned' : ''}">◇</span>`,
      )
      .join('');
    return `<button class="level-card ${locked ? 'locked' : ''}" data-level="${level.id}" ${locked ? 'disabled' : ''} aria-label="${locked ? 'Locked: ' : ''}${level.title}">
      <span class="level-number">${String(level.order).padStart(2, '0')}</span>
      <span class="level-meta"><strong>${level.title}</strong><small>${level.subtitle}</small></span>
      <span class="level-result">${stars}<small>${record ? `${record.bestMoves} moves · ${formatTime(record.bestTime)}` : locked ? 'LOCKED' : 'UNRESOLVED'}</small></span>
    </button>`;
  }

  private showHow = (): void => {
    this.destroyGame();
    this.previousView = this.view === 'play' ? 'play' : 'title';
    this.view = 'how';
    this.root.innerHTML = `<main class="screen-shell content-screen">
      ${this.screenHeader('Field Manual', 'Four principles. One living beam.')}
      <section class="manual-grid">
        ${this.manualCard('01', 'Reflection', 'The outgoing angle mirrors the incoming angle.', '<path d="M12 86 66 32M12 86h35M66 32v36"/>')}
        ${this.manualCard('02', 'Refraction', 'Light changes direction as it enters and leaves glass.', '<path d="M10 54h44M66 54h44M54 14v82M12 24l42 30 38 28"/>')}
        ${this.manualCard('03', 'Dispersion', 'Our readable RGB model bends blue most and red least.', '<path d="m16 74 38-20-24-22zM54 54l52-24M54 54l56 4M54 54l50 32"/>')}
        ${this.manualCard('04', 'Focus', 'Convex lenses converge; concave lenses diverge.', '<path d="M16 28 58 54 16 80M58 18q18 36 0 72M58 54l48-24M58 54h52M58 54l48 24"/>')}
      </section>
      <section class="controls-reference">
        <h2>Laboratory controls</h2>
        <div><kbd>Q</kbd><kbd>E</kbd><span>Rotate 5°</span><kbd>Shift</kbd><span>Snap 15°</span><kbd>↑ ↓ ← →</kbd><span>Nudge</span><kbd>Z</kbd><kbd>Y</kbd><span>Undo / redo</span><kbd>H</kbd><span>Hint</span><kbd>R</kbd><span>Reset</span></div>
      </section>
    </main>`;
    this.bindCommonActions();
  };

  private manualCard(number: string, title: string, copy: string, path: string): string {
    return `<article class="manual-card"><span>${number}</span><svg viewBox="0 0 120 110" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2">${path}</svg><h2>${title}</h2><p>${copy}</p></article>`;
  }

  private showCredits = (): void => {
    this.destroyGame();
    this.view = 'credits';
    this.root.innerHTML = `<main class="screen-shell content-screen compact-page">
      ${this.screenHeader('Credits', 'Built in the dark, for curious minds.')}
      <section class="prose-panel">
        <p class="eyebrow">Photon Maze</p><h2>An original interactive optics puzzle</h2>
        <p>Design, engineering, procedural graphics, and procedural audio created for this project. Optical behavior uses a deterministic geometric model with game-friendly RGB dispersion and a paraxial thin-lens approximation.</p>
        <dl><div><dt>Game framework</dt><dd>Phaser 3</dd></div><div><dt>Build system</dt><dd>Vite + TypeScript</dd></div><div><dt>Testing</dt><dd>Vitest</dd></div></dl>
        <p>No external art, audio, remote fonts, tracking, or proprietary services are used.</p>
      </section>
    </main>`;
    this.bindCommonActions();
  };

  private showSettings = (): void => {
    this.destroyGame();
    this.previousView = this.view === 'levels' ? 'levels' : 'title';
    this.view = 'settings';
    this.root.innerHTML = `<main class="screen-shell content-screen compact-page">
      ${this.screenHeader('Settings', 'Tune the laboratory to your senses.')}
      ${this.settingsMarkup(false)}
    </main>`;
    this.bindCommonActions();
    this.bindSettings();
  };

  private settingsMarkup(overlay: boolean): string {
    const settings = this.save.settings;
    return `<section class="settings-panel ${overlay ? 'overlay-settings' : ''}">
      <div class="settings-group"><p class="eyebrow">Audio</p>
        ${this.rangeSetting('masterVolume', 'Master', settings.masterVolume)}
        ${this.rangeSetting('ambienceVolume', 'Ambience', settings.ambienceVolume)}
        ${this.rangeSetting('effectsVolume', 'Effects', settings.effectsVolume)}
        ${this.toggleSetting('muted', 'Mute all audio', settings.muted, 'The game remains fully readable without sound.')}
      </div>
      <div class="settings-group"><p class="eyebrow">Display & access</p>
        ${this.toggleSetting('reducedMotion', 'Reduced motion', settings.reducedMotion, 'Replaces movement-heavy transitions with fades.')}
        ${this.toggleSetting('highContrast', 'High contrast', settings.highContrast, 'Strengthens UI and board edge contrast.')}
        ${this.toggleSetting('colorAssistance', 'Color assistance', settings.colorAssistance, 'Adds persistent R, G, and B channel labels.')}
        ${this.toggleSetting('screenShake', 'Screen shake', settings.screenShake, 'Optional and off by default.')}
        ${this.toggleSetting('snapGrid', 'Placement snap', settings.snapGrid, 'Uses a subtle 5-unit positioning grid.')}
      </div>
      ${overlay ? '<button class="primary" data-action="close-settings">Done</button>' : '<div class="danger-zone"><div><strong>Reset campaign</strong><small>Erase stars, records, and unlocked levels.</small></div><button class="danger" data-action="reset-progress">Reset Progress</button></div>'}
    </section>`;
  }

  private rangeSetting(key: keyof GameSettings, label: string, value: number): string {
    return `<label class="range-row"><span>${label}<output>${Math.round(value * 100)}%</output></span><input type="range" min="0" max="1" step="0.01" value="${value}" data-setting="${key}" aria-label="${label} volume"></label>`;
  }

  private toggleSetting(
    key: keyof GameSettings,
    label: string,
    checked: boolean,
    description: string,
  ): string {
    return `<label class="toggle-row"><span><strong>${label}</strong><small>${description}</small></span><input type="checkbox" data-setting="${key}" ${checked ? 'checked' : ''}><i aria-hidden="true"></i></label>`;
  }

  private screenHeader(title: string, subtitle: string): string {
    return `<header class="screen-header"><button class="icon-button" data-action="back" aria-label="Back">${icon('back')}</button><div><p class="eyebrow">Photon Maze / Laboratory</p><h1>${title}</h1><p>${subtitle}</p></div><div class="header-mark" aria-hidden="true"></div></header>`;
  }

  private startLevel = (levelId: string): void => {
    this.destroyGame();
    const level = getLevel(levelId);
    this.view = 'play';
    this.completed = false;
    this.paused = false;
    this.hintIndex = 0;
    this.settingsOverlay = false;
    this.session = new GameSession(level, this.save.settings.snapGrid);
    const inventory = level.inventory
      .map(
        (item) =>
          `<button class="inventory-item" data-inventory="${item.id}"><span class="optic-icon ${item.type}"></span><strong>${typeName(item)}</strong><small>Place on board</small></button>`,
      )
      .join('');
    const debugPanel =
      new URLSearchParams(location.search).get('debug') === '1'
        ? `<div class="debug-panel"><span>AUTHOR MODE</span><button data-action="debug-solution">Apply solution</button><button data-action="debug-copy">Copy state JSON</button></div>`
        : '';
    this.root.innerHTML = `<main class="game-screen">
      <header class="game-topbar">
        <button class="brand-button" data-action="title" aria-label="Return to title"><i></i><span>Photon Maze</span></button>
        <div class="objective-block"><span>Experiment ${String(level.order).padStart(2, '0')}</span><strong>${level.title}</strong><small>${level.objective}</small></div>
        <div class="hud-metrics"><span>Moves<strong id="moves-value">0 / ${level.parMoves}</strong></span><span>Time<strong id="time-value">0:00</strong></span></div>
        <div class="hud-actions">
          <button class="icon-button" data-action="undo" aria-label="Undo" title="Undo (Z)">${icon('undo')}</button>
          <button class="icon-button" data-action="redo" aria-label="Redo" title="Redo (Y)">${icon('redo')}</button>
          <button class="icon-button" data-action="reset" aria-label="Reset level" title="Reset (R)">${icon('reset')}</button>
          <button class="icon-button" data-action="hint" aria-label="Show hint" title="Hint (H)">${icon('hint')}</button>
          <button class="icon-button" data-action="mute" aria-label="Toggle audio">${icon('sound')}</button>
          <button class="icon-button" data-action="pause" aria-label="Pause">${icon('pause')}</button>
        </div>
      </header>
      <div class="game-workspace">
        <section class="board-wrap" aria-label="Optical puzzle board"><div id="game-root"></div><div class="board-status"><span>LIVE TRACE</span><span id="ray-count">0 RAYS</span><span>λ RGB MODEL</span></div></section>
        <aside class="instrument-panel">
          <div class="panel-section"><p class="eyebrow">Receivers</p><div id="receiver-list"></div></div>
          <div class="panel-section inventory-section"><p class="eyebrow">Available instruments</p>${inventory || '<p class="empty-note">All instruments are already on the bench.</p>'}</div>
          <div class="panel-section selected-section"><p class="eyebrow">Selected instrument</p><div id="selected-detail"><p class="empty-note">Select an optical element.</p></div></div>
          <div class="panel-section"><p class="eyebrow">Bench elements</p><div id="element-list" class="element-list"></div></div>
        </aside>
      </div>
      <div class="touch-controls" aria-label="Touch manipulation controls">
        <button data-action="rotate-left">${icon('rotate-left')} Rotate left</button><button data-action="rotate-right">${icon('rotate-right')} Rotate right</button><button data-action="return">${icon('return')} Return</button>
      </div>
      ${debugPanel}
      <div id="game-overlay" class="game-overlay" hidden></div>
      <div id="toast" class="toast" role="status" aria-live="polite"></div>
    </main>`;
    this.bindGameActions();
    const scene = new LabScene(this.session, {
      onSelection: (id) => {
        if (id) this.audio.cue('select');
        this.updateSelectedPanel();
      },
      onTransformCommitted: (valid) => {
        this.audio.cue(valid ? 'place' : 'invalid');
        if (!valid) this.toast('Invalid placement — restored to the last valid position.');
      },
    });
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game-root',
      width: 960,
      height: 540,
      backgroundColor: '#07101c',
      transparent: false,
      scene,
      render: { antialias: true, roundPixels: false },
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      input: { activePointers: 3 },
    });
    this.unsubscribeSession = this.session.subscribe(this.onSessionUpdate);
    this.timerInterval = window.setInterval(() => this.updateTimer(), 250);
    if (level.order === 1 && !this.save.onboardingSeen) this.showOnboarding();
  };

  private onSessionUpdate = (snapshot: SessionSnapshot): void => {
    this.currentSnapshot = snapshot;
    const moves = document.querySelector('#moves-value');
    if (moves) moves.textContent = `${snapshot.moves} / ${snapshot.level.parMoves}`;
    const rayCount = document.querySelector('#ray-count');
    if (rayCount)
      rayCount.textContent = `${snapshot.trace.tracedRayCount} ${snapshot.trace.tracedRayCount === 1 ? 'RAY' : 'RAYS'}`;
    const undo = document.querySelector<HTMLButtonElement>('[data-action="undo"]');
    const redo = document.querySelector<HTMLButtonElement>('[data-action="redo"]');
    if (undo) undo.disabled = !snapshot.canUndo;
    if (redo) redo.disabled = !snapshot.canRedo;
    this.updateReceivers(snapshot.trace.receivers);
    this.updateSelectedPanel();
    this.updateElementList();
    this.updateInventoryButtons();
    if (this.completed) return;
    if (this.session?.isSolved()) {
      if (this.solveTimer === null)
        this.solveTimer = window.setTimeout(() => this.completeLevel(), 600);
    } else if (this.solveTimer !== null) {
      window.clearTimeout(this.solveTimer);
      this.solveTimer = null;
    }
  };

  private updateReceivers(readings: readonly ReceiverReading[]): void {
    const list = document.querySelector('#receiver-list');
    if (!list) return;
    list.innerHTML = readings
      .map(
        (reading, index) =>
          `<div class="receiver-row ${reading.satisfied ? 'satisfied' : ''}"><span class="receiver-glyph"><i></i></span><span><strong>Receiver ${String.fromCharCode(65 + index)}</strong><small>R ${Math.round(reading.red * 100)} · G ${Math.round(reading.green * 100)} · B ${Math.round(reading.blue * 100)}</small></span><b>${reading.satisfied ? 'STABLE' : 'SEARCHING'}</b></div>`,
      )
      .join('');
  }

  private updateSelectedPanel(): void {
    const panel = document.querySelector('#selected-detail');
    const controls = document.querySelector('.touch-controls');
    if (!panel || !this.currentSnapshot) return;
    const id = this.currentSnapshot.selectedId;
    const state = this.currentSnapshot.states.find((entry) => entry.id === id && entry.placed);
    const object = id ? objectTemplate(this.currentSnapshot.level, id) : undefined;
    if (!state || !object) {
      panel.innerHTML = '<p class="empty-note">Select an optical element.</p>';
      controls?.classList.remove('active');
      return;
    }
    const property =
      object.type === 'lens'
        ? `Focal length ${object.focalLength > 0 ? '+' : ''}${object.focalLength}`
        : object.type === 'prism'
          ? 'Dispersive glass · RGB'
          : 'Reflectivity 98%';
    panel.innerHTML = `<div class="selected-readout"><span class="optic-icon ${object.type}"></span><div><strong>${typeName(object)}</strong><small>${property}</small></div><output>${Math.round((state.rotation * 180) / Math.PI)}°</output></div>`;
    controls?.classList.add('active');
  }

  private updateElementList(): void {
    const list = document.querySelector('#element-list');
    if (!list || !this.currentSnapshot) return;
    list.innerHTML = this.currentSnapshot.states
      .filter((state) => state.placed)
      .map((state) => {
        const object = objectTemplate(this.currentSnapshot!.level, state.id);
        return object
          ? `<button data-select="${state.id}" class="${state.id === this.currentSnapshot!.selectedId ? 'active' : ''}"><span class="optic-icon ${object.type}"></span>${typeName(object)}</button>`
          : '';
      })
      .join('');
    list.querySelectorAll<HTMLButtonElement>('[data-select]').forEach((button) =>
      button.addEventListener('click', () => {
        this.session?.select(button.dataset.select ?? null);
        this.audio.cue('select');
      }),
    );
  }

  private updateInventoryButtons(): void {
    if (!this.currentSnapshot) return;
    this.root.querySelectorAll<HTMLButtonElement>('[data-inventory]').forEach((button) => {
      const state = this.currentSnapshot?.states.find(
        (entry) => entry.id === button.dataset.inventory,
      );
      const placed = state?.placed === true;
      button.disabled = placed;
      const label = button.querySelector('small');
      if (label) label.textContent = placed ? 'On board · return to reuse' : 'Place on board';
    });
  }

  private completeLevel(): void {
    if (!this.session?.isSolved() || this.completed) return;
    this.completed = true;
    this.solveTimer = null;
    this.audio.cue('complete');
    const snapshot = this.session.snapshot();
    const minReceived = Math.min(...snapshot.trace.receivers.map((receiver) => receiver.total));
    const elegance =
      snapshot.level.elegance.minIntensity !== undefined
        ? minReceived >= snapshot.level.elegance.minIntensity
        : snapshot.level.elegance.maxPlaced !== undefined
          ? snapshot.states.filter(
              (state) =>
                state.placed && snapshot.level.inventory.some((item) => item.id === state.id),
            ).length <= snapshot.level.elegance.maxPlaced
          : true;
    const stars = 1 + (snapshot.moves <= snapshot.level.parMoves ? 1 : 0) + (elegance ? 1 : 0);
    const previous = this.save.records[snapshot.level.id];
    const record: LevelRecord = {
      stars: Math.max(stars, previous?.stars ?? 0),
      bestMoves: previous ? Math.min(previous.bestMoves, snapshot.moves) : snapshot.moves,
      bestTime: previous
        ? Math.min(previous.bestTime, Math.round(snapshot.elapsedMs))
        : Math.round(snapshot.elapsedMs),
    };
    this.save = {
      ...this.save,
      unlocked: Math.min(12, Math.max(this.save.unlocked, snapshot.level.order + 1)),
      records: { ...this.save.records, [snapshot.level.id]: record },
    };
    storeSave(this.save);
    const overlay = document.querySelector<HTMLElement>('#game-overlay');
    if (!overlay) return;
    const starMarkup = [1, 2, 3]
      .map(
        (star, index) =>
          `<span class="completion-star ${star <= stars ? 'earned' : ''}" style="--delay:${index * 90}ms">◇</span>`,
      )
      .join('');
    const final = snapshot.level.order === 12;
    overlay.hidden = false;
    overlay.innerHTML = `<section class="completion-panel" role="dialog" aria-modal="true" aria-labelledby="completion-title">
      <p class="eyebrow">${final ? 'Campaign complete' : 'Receiver array stable'}</p><h2 id="completion-title">${final ? 'The maze answers in light.' : snapshot.level.title + ' resolved'}</h2>
      <div class="completion-stars">${starMarkup}</div>
      <div class="completion-stats"><span>Moves<strong>${snapshot.moves}</strong><small>Par ${snapshot.level.parMoves}</small></span><span>Time<strong>${formatTime(snapshot.elapsedMs)}</strong><small>Best ${formatTime(record.bestTime)}</small></span><span>Intensity<strong>${Math.round(minReceived * 100)}%</strong><small>${snapshot.level.elegance.label}</small></span></div>
      <div class="completion-actions"><button data-action="replay">Replay</button><button data-action="levels">Level Select</button><button class="primary" data-action="${final ? 'campaign-complete' : 'next'}">${final ? 'Conclude Campaign' : 'Next Experiment'} ${icon('play')}</button></div>
    </section>`;
    this.bindOverlayActions();
  }

  private showCampaignComplete(): void {
    this.destroyGame();
    this.view = 'campaign-complete';
    const stars = Object.values(this.save.records).reduce((sum, record) => sum + record.stars, 0);
    this.root.innerHTML = `<main class="campaign-finale screen-shell"><div class="finale-rays" aria-hidden="true"><i></i><i></i><i></i></div><section><p class="eyebrow">All receivers synchronized</p><h1>Darkness is only<br>an unsolved path.</h1><p>You completed the Photon Maze with <strong>${stars} / 36 stars</strong>. Every beam was simulated. Every receiver was earned.</p><div><button class="primary xl" data-action="levels">Revisit the Laboratory</button><button data-action="title">Return to Title</button></div></section></main>`;
    this.bindCommonActions();
  }

  private showOnboarding(): void {
    const overlay = document.querySelector<HTMLElement>('#game-overlay');
    if (!overlay || !this.session?.level.tutorial) return;
    overlay.hidden = false;
    overlay.innerHTML = `<section class="onboarding-panel" role="dialog" aria-modal="true"><p class="eyebrow">First calibration</p><h2>Move light with intent.</h2><ol>${this.session.level.tutorial.map((step) => `<li>${step}</li>`).join('')}</ol><div><button data-action="skip-onboarding">Skip</button><button class="primary" data-action="finish-onboarding">Begin</button></div></section>`;
    this.session.pause(true);
    this.bindOverlayActions();
  }

  private togglePause(): void {
    if (!this.session || this.completed) return;
    this.paused = !this.paused;
    this.session.pause(this.paused);
    const overlay = document.querySelector<HTMLElement>('#game-overlay');
    if (!overlay) return;
    overlay.hidden = !this.paused;
    if (!this.paused) {
      overlay.innerHTML = '';
      return;
    }
    overlay.innerHTML = `<section class="pause-panel" role="dialog" aria-modal="true"><p class="eyebrow">Experiment suspended</p><h2>Pause</h2><button class="primary" data-action="resume">Resume</button><button data-action="restart">Restart Experiment</button><button data-action="overlay-settings">Settings</button><button data-action="levels">Level Select</button><button data-action="title">Title Screen</button></section>`;
    this.bindOverlayActions();
  }

  private showHint(): void {
    if (!this.session) return;
    const hint = this.session.level.hints[this.hintIndex];
    this.hintIndex = Math.min(2, this.hintIndex + 1);
    this.audio.cue('hint');
    this.toast(`Hint ${this.hintIndex}/3 — ${hint}`, 5200);
  }

  private openOverlaySettings(): void {
    const overlay = document.querySelector<HTMLElement>('#game-overlay');
    if (!overlay) return;
    this.settingsOverlay = true;
    overlay.hidden = false;
    overlay.innerHTML = `<section class="settings-dialog" role="dialog" aria-modal="true"><header><div><p class="eyebrow">Experiment preferences</p><h2>Settings</h2></div><button class="icon-button" data-action="close-settings" aria-label="Close">×</button></header>${this.settingsMarkup(true)}</section>`;
    this.bindOverlayActions();
    this.bindSettings();
  }

  private closeOverlaySettings(): void {
    this.settingsOverlay = false;
    const overlay = document.querySelector<HTMLElement>('#game-overlay');
    if (!overlay) return;
    if (this.paused) {
      this.paused = false;
      this.togglePause();
    } else {
      overlay.hidden = true;
      overlay.innerHTML = '';
    }
  }

  private bindCommonActions(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((button) => {
      button.addEventListener('click', () => this.handleAction(button.dataset.action ?? ''));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-level]').forEach((button) => {
      button.addEventListener('click', () => this.startLevel(button.dataset.level ?? 'level-01'));
    });
  }

  private bindGameActions(): void {
    this.bindCommonActions();
    this.root.querySelectorAll<HTMLButtonElement>('[data-inventory]').forEach((button) => {
      button.addEventListener('click', () => {
        const placed = this.session?.placeFromInventory(button.dataset.inventory ?? '') ?? false;
        this.audio.cue(placed ? 'place' : 'invalid');
        if (!placed)
          this.toast('No valid central placement is available. Move another instrument first.');
      });
    });
  }

  private bindOverlayActions(): void {
    document
      .querySelectorAll<HTMLButtonElement>('#game-overlay [data-action]')
      .forEach((button) => {
        button.addEventListener('click', () => this.handleAction(button.dataset.action ?? ''));
      });
  }

  private bindSettings(): void {
    this.root.querySelectorAll<HTMLInputElement>('[data-setting]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.setting as keyof GameSettings;
        const value = input.type === 'checkbox' ? input.checked : Number(input.value);
        this.save = { ...this.save, settings: { ...this.save.settings, [key]: value } };
        storeSave(this.save);
        this.audio.updateSettings(this.save.settings);
        this.applySettingsClasses();
        const output = input.closest('label')?.querySelector('output');
        if (output && typeof value === 'number') output.textContent = `${Math.round(value * 100)}%`;
      });
    });
  }

  private handleAction(action: string): void {
    void this.audio.unlock();
    if (action === 'play')
      this.startLevel(`level-${String(Math.min(this.save.unlocked, 12)).padStart(2, '0')}`);
    else if (action === 'title') this.showTitle();
    else if (action === 'levels') this.showLevels();
    else if (action === 'how') this.showHow();
    else if (action === 'settings') this.showSettings();
    else if (action === 'credits') this.showCredits();
    else if (action === 'back') {
      if (this.previousView === 'levels') this.showLevels();
      else this.showTitle();
    } else if (action === 'undo' && this.session?.undo()) this.audio.cue('undo');
    else if (action === 'redo' && this.session?.redo()) this.audio.cue('undo');
    else if (action === 'reset' || action === 'restart') {
      this.session?.reset();
      this.audio.cue('undo');
      if (action === 'restart' && this.paused) this.togglePause();
    } else if (action === 'hint') this.showHint();
    else if (action === 'pause' || action === 'resume') this.togglePause();
    else if (action === 'mute') this.updateSetting('muted', !this.save.settings.muted);
    else if (action === 'rotate-left' && this.session?.rotateSelected(-Math.PI / 36))
      this.audio.cue('rotate');
    else if (action === 'rotate-right' && this.session?.rotateSelected(Math.PI / 36))
      this.audio.cue('rotate');
    else if (action === 'return' && this.session?.returnSelected()) this.audio.cue('place');
    else if (action === 'replay') this.startLevel(this.session?.level.id ?? 'level-01');
    else if (action === 'next')
      this.startLevel(
        `level-${String(Math.min(12, (this.session?.level.order ?? 1) + 1)).padStart(2, '0')}`,
      );
    else if (action === 'campaign-complete') this.showCampaignComplete();
    else if (action === 'skip-onboarding' || action === 'finish-onboarding')
      this.finishOnboarding();
    else if (action === 'overlay-settings') this.openOverlaySettings();
    else if (action === 'close-settings') this.closeOverlaySettings();
    else if (action === 'reset-progress') this.confirmResetProgress();
    else if (action === 'debug-solution') this.session?.applyAuthoredSolution();
    else if (action === 'debug-copy') this.copyDebugState();
  }

  private copyDebugState(): void {
    if (!this.currentSnapshot) return;
    const exported = JSON.stringify(
      { levelId: this.currentSnapshot.level.id, states: this.currentSnapshot.states },
      null,
      2,
    );
    void navigator.clipboard.writeText(exported).then(
      () => this.toast('Current element state copied as JSON.'),
      () => this.toast('Clipboard access was unavailable.'),
    );
  }

  private finishOnboarding(): void {
    this.save = { ...this.save, onboardingSeen: true };
    storeSave(this.save);
    this.session?.pause(false);
    const overlay = document.querySelector<HTMLElement>('#game-overlay');
    if (overlay) {
      overlay.hidden = true;
      overlay.innerHTML = '';
    }
  }

  private confirmResetProgress(): void {
    const confirmed = window.confirm(
      'Reset all Photon Maze progress? Settings will also return to defaults.',
    );
    if (!confirmed) return;
    clearSave();
    this.save = DEFAULT_SAVE;
    this.audio.updateSettings(this.save.settings);
    this.applySettingsClasses();
    this.toast('Campaign progress reset.');
    this.showSettings();
  }

  private updateSetting<Key extends keyof GameSettings>(key: Key, value: GameSettings[Key]): void {
    this.save = { ...this.save, settings: { ...this.save.settings, [key]: value } };
    storeSave(this.save);
    this.audio.updateSettings(this.save.settings);
    this.applySettingsClasses();
  }

  private applySettingsClasses(): void {
    document.documentElement.classList.toggle('reduced-motion', this.save.settings.reducedMotion);
    document.documentElement.classList.toggle('high-contrast', this.save.settings.highContrast);
    document.documentElement.classList.toggle(
      'color-assistance',
      this.save.settings.colorAssistance,
    );
  }

  private updateTimer(): void {
    if (!this.session) return;
    const value = document.querySelector('#time-value');
    if (value) value.textContent = formatTime(this.session.snapshot().elapsedMs);
  }

  private toast(message: string, duration = 3000): void {
    const toast = document.querySelector<HTMLElement>('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('visible');
    window.setTimeout(() => toast.classList.remove('visible'), duration);
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (this.view !== 'play' || !this.session || this.settingsOverlay) return;
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLButtonElement) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') {
      this.togglePause();
      event.preventDefault();
      return;
    }
    if (this.paused || this.completed) return;
    const step = event.shiftKey ? 10 : 2;
    let handled = true;
    if (key === 'q') this.session.rotateSelected(-Math.PI / 36, event.shiftKey);
    else if (key === 'e') this.session.rotateSelected(Math.PI / 36, event.shiftKey);
    else if (key === 'arrowleft') this.session.nudgeSelected(-step, 0);
    else if (key === 'arrowright') this.session.nudgeSelected(step, 0);
    else if (key === 'arrowup') this.session.nudgeSelected(0, -step);
    else if (key === 'arrowdown') this.session.nudgeSelected(0, step);
    else if (key === 'delete' || key === 'backspace') this.session.returnSelected();
    else if (key === 'h') this.showHint();
    else if (key === 'r') this.session.reset();
    else if (key === 'z' && (event.metaKey || event.ctrlKey)) {
      if (event.shiftKey) this.session.redo();
      else this.session.undo();
    } else if (key === 'y' && (event.metaKey || event.ctrlKey)) this.session.redo();
    else handled = false;
    if (handled) event.preventDefault();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.game?.loop.sleep();
      this.audio.suspend();
      this.session?.pause(true);
    } else {
      this.game?.loop.wake();
      this.audio.resume();
      if (!this.paused) this.session?.pause(false);
    }
  };

  private destroyGame(): void {
    if (this.solveTimer !== null) window.clearTimeout(this.solveTimer);
    if (this.timerInterval !== null) window.clearInterval(this.timerInterval);
    this.solveTimer = null;
    this.timerInterval = null;
    this.unsubscribeSession?.();
    this.unsubscribeSession = null;
    this.game?.destroy(true);
    this.game = null;
    this.session = null;
    this.currentSnapshot = null;
  }
}
