export class InputManager {
  keys = new Set<string>();
  cameraYaw = 0;
  cameraPitch = 0.42;
  cameraDistance = 12.5;
  manualLookTimer = 0;

  private isDragging = false;
  private dragMoved = false;
  private lastX = 0;
  private lastY = 0;
  private downX = 0;
  private downY = 0;
  private canvas: HTMLCanvasElement;

  // Virtual Touch Joystick state
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchJoyId: number | null = null;
  private touchCamId: number | null = null;
  private touchCamLastX = 0;
  private touchCamLastY = 0;

  // Native Gamepad API state
  private gpMoveX = 0;
  private gpMoveZ = 0;
  private gpSprint = false;
  private gpPrevButtons: boolean[] = [];

  onPunch?: () => void;
  onDash?: () => void;
  onJumpEdge?: () => void;
  onInteract?: () => void;
  onSecondaryAction?: () => void;
  onUseStopSign?: () => void;
  onUseSmokeBomb?: () => void;
  onToggleSkateboard?: () => void;
  onWave?: () => void;
  onSummonCar?: () => void;
  onStartTaxi?: () => void;
  onFireWaterBlaster?: () => void;
  onDropBanana?: () => void;
  onUseHealPotion?: () => void;
  onSelectForm?: (index: number) => void;
  onActivateForm?: () => void;
  onToggleGacha?: () => void;
  onToggleShop?: () => void;
  onToggleAchievements?: () => void;
  onToggleHelp?: () => void;
  isModalOpen: () => boolean = () => false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bindEvents();
    this.bindTouchControls();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (isTyping) return;

      const code = e.code;
      if (code === 'Enter' && !this.isModalOpen()) {
        const chatInput = document.getElementById('chat-input') as HTMLInputElement | null;
        if (chatInput) {
          e.preventDefault();
          chatInput.focus();
        }
        return;
      }
      if (code === 'KeyB') {
        this.onToggleShop?.();
        return;
      }
      if (code === 'KeyG') {
        this.onToggleGacha?.();
        return;
      }
      if (code === 'KeyH') {
        this.onToggleAchievements?.();
        return;
      }
      if (code === 'Escape') {
        if (this.isModalOpen()) {
          this.onToggleHelp?.();
        }
        return;
      }
      if (this.isModalOpen()) return;

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        if (code === 'Space') this.onJumpEdge?.();
        if (code === 'KeyE') this.onInteract?.();
        if (code === 'KeyQ') this.onSecondaryAction?.();
        if (code === 'KeyF') this.onPunch?.();
        if (code === 'KeyC') this.onDash?.();
        if (code === 'KeyR') this.onUseStopSign?.();
        if (code === 'KeyX') this.onUseSmokeBomb?.();
        if (code === 'KeyT') this.onToggleSkateboard?.();
        if (code === 'KeyZ') this.onWave?.();
        if (code === 'KeyJ') this.onSummonCar?.();
        if (code === 'KeyY') this.onStartTaxi?.();
        if (code === 'KeyU') this.onFireWaterBlaster?.();
        if (code === 'KeyI') this.onDropBanana?.();
        if (code === 'KeyK') this.onUseHealPotion?.();
        if (code === 'KeyV') this.onActivateForm?.();
        if (code === 'Digit1') this.onSelectForm?.(0);
        if (code === 'Digit2') this.onSelectForm?.(1);
        if (code === 'Digit3') this.onSelectForm?.(2);
        if (code === 'Digit4') this.onSelectForm?.(3);
        if (code === 'Digit5') this.onSelectForm?.(4);
        if (code === 'Digit6') this.onSelectForm?.(5);
        if (code === 'Digit7') this.onSelectForm?.(6);
        if (code === 'Digit8') this.onSelectForm?.(7);
        if (code === 'Digit9') this.onSelectForm?.(8);
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.isDragging = false;
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.isModalOpen()) return;
      this.isDragging = true;
      this.dragMoved = false;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.downX = e.clientX;
      this.downY = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.isModalOpen()) return;
      if (!this.isDragging && document.pointerLockElement !== this.canvas) return;

      const dx = document.pointerLockElement === this.canvas ? e.movementX : e.clientX - this.lastX;
      const dy = document.pointerLockElement === this.canvas ? e.movementY : e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;

      if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > 6) {
        this.dragMoved = true;
        this.manualLookTimer = 1.6;
      }

      this.cameraYaw -= dx * 0.0055;
      this.cameraPitch = Math.max(0.18, Math.min(1.05, this.cameraPitch + dy * 0.0045));
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.isDragging) return;
      const wasQuickLeftClick = e.button === 0 && !this.dragMoved && !this.isModalOpen();
      this.isDragging = false;
      if (wasQuickLeftClick) {
        this.onPunch?.();
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.isModalOpen()) return;
        e.preventDefault();
        this.cameraDistance = Math.max(7.5, Math.min(20, this.cameraDistance + e.deltaY * 0.008));
      },
      { passive: false }
    );
  }

  private bindTouchControls(): void {
    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const touchHud = document.getElementById('touch-controls');
    if (touchHud && isTouchDevice) {
      touchHud.classList.remove('hidden');
    }

    const joyZone = document.getElementById('touch-joy-zone');
    const joyKnob = document.getElementById('touch-joy-knob');
    const maxR = 42;

    if (joyZone && joyKnob) {
      const updateJoy = (clientX: number, clientY: number) => {
        const rect = joyZone.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.touchMoveX = dx / maxR;
        this.touchMoveZ = dy / maxR;
      };

      joyZone.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          const t = e.changedTouches[0];
          this.touchJoyId = t.identifier;
          updateJoy(t.clientX, t.clientY);
        },
        { passive: false }
      );

      joyZone.addEventListener(
        'touchmove',
        (e) => {
          e.preventDefault();
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === this.touchJoyId) {
              updateJoy(t.clientX, t.clientY);
            }
          }
        },
        { passive: false }
      );

      const resetJoy = (e: TouchEvent) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this.touchJoyId) {
            this.touchJoyId = null;
            this.touchMoveX = 0;
            this.touchMoveZ = 0;
            joyKnob.style.transform = 'translate(0px, 0px)';
          }
        }
      };
      joyZone.addEventListener('touchend', resetJoy);
      joyZone.addEventListener('touchcancel', resetJoy);
    }

    // Touch camera drag on canvas
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (this.isModalOpen()) return;
        const t = e.changedTouches[0];
        if (this.touchCamId === null) {
          this.touchCamId = t.identifier;
          this.touchCamLastX = t.clientX;
          this.touchCamLastY = t.clientY;
        }
      },
      { passive: true }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (this.isModalOpen()) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this.touchCamId) {
            const dx = t.clientX - this.touchCamLastX;
            const dy = t.clientY - this.touchCamLastY;
            this.touchCamLastX = t.clientX;
            this.touchCamLastY = t.clientY;
            this.cameraYaw -= dx * 0.007;
            this.cameraPitch = Math.max(0.18, Math.min(1.05, this.cameraPitch + dy * 0.005));
            this.manualLookTimer = 1.6;
          }
        }
      },
      { passive: true }
    );

    const endCamTouch = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.touchCamId) {
          this.touchCamId = null;
        }
      }
    };
    this.canvas.addEventListener('touchend', endCamTouch);
    this.canvas.addEventListener('touchcancel', endCamTouch);

    // Touch Action Buttons
    const bindBtn = (id: string, cb: () => void) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          if (!this.isModalOpen()) cb();
        },
        { passive: false }
      );
      el.addEventListener('click', () => {
        if (!this.isModalOpen()) cb();
      });
    };

    bindBtn('touch-punch', () => this.onPunch?.());
    bindBtn('touch-jump', () => this.onJumpEdge?.());
    bindBtn('touch-interact', () => this.onInteract?.());
    bindBtn('touch-dash', () => this.onDash?.());
    bindBtn('touch-skate', () => this.onToggleSkateboard?.());
  }

  pollGamepad(dt: number): void {
    if (this.isModalOpen() || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    const gp = pads?.[0];
    if (!gp) {
      this.gpMoveX = 0;
      this.gpMoveZ = 0;
      this.gpSprint = false;
      return;
    }

    const dead = 0.18;
    const lx = Math.abs(gp.axes[0] ?? 0) > dead ? gp.axes[0] : 0;
    const ly = Math.abs(gp.axes[1] ?? 0) > dead ? gp.axes[1] : 0;
    const rx = Math.abs(gp.axes[2] ?? 0) > dead ? gp.axes[2] : 0;
    const ry = Math.abs(gp.axes[3] ?? 0) > dead ? gp.axes[3] : 0;

    this.gpMoveX = lx;
    this.gpMoveZ = ly;
    this.cameraYaw -= rx * 2.4 * dt;
    this.cameraPitch = Math.max(0.18, Math.min(1.05, this.cameraPitch + ry * 1.6 * dt));
    if (rx !== 0 || ry !== 0) this.manualLookTimer = 1.6;
    this.gpSprint = Boolean(gp.buttons[6]?.pressed || gp.buttons[10]?.pressed);

    const pressed = gp.buttons.map((b) => Boolean(b?.pressed));
    const justPressed = (idx: number) => pressed[idx] && !this.gpPrevButtons[idx];

    if (justPressed(0)) this.onJumpEdge?.(); // A / Cross
    if (justPressed(1)) this.onDash?.(); // B / Circle
    if (justPressed(2) || justPressed(7)) this.onPunch?.(); // X / Square / RT
    if (justPressed(3)) this.onInteract?.(); // Y / Triangle
    if (justPressed(4)) this.onToggleSkateboard?.(); // LB
    if (justPressed(5)) this.onActivateForm?.(); // RB
    if (justPressed(12)) this.onSelectForm?.(0); // D-Pad Up -> Form 1
    if (justPressed(15)) this.onSelectForm?.(1); // D-Pad Right -> Form 2
    if (justPressed(13)) this.onSelectForm?.(2); // D-Pad Down -> Form 3
    if (justPressed(14)) this.onSelectForm?.(3); // D-Pad Left -> Form 4

    this.gpPrevButtons = pressed;
  }

  getMoveAxes(): { x: number; z: number } {
    let x = this.touchMoveX + this.gpMoveX;
    let z = this.touchMoveZ + this.gpMoveZ;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }

  isSprinting(): boolean {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.gpSprint;
  }

  isCameraDragging(): boolean {
    return this.isDragging || this.touchCamId !== null;
  }

  isJumpPressed(): boolean {
    return this.keys.has('Space');
  }
}
