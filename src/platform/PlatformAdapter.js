/**
 * PlatformAdapter handles accurate phone / tablet / desktop detection,
 * portrait & landscape orientation tracking, visualViewport & orientationchange
 * debounced resizing, visibility auto-pause, and hardware quality recommendations.
 */
export class PlatformAdapter {
  constructor(mountEl, eventBus) {
    this.mountEl = mountEl;
    this.eventBus = eventBus;

    this.ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    this.isAndroid = /Android/i.test(this.ua);
    this.isIOS =
      /iPad|iPhone|iPod/i.test(this.ua) ||
      (/Macintosh/i.test(this.ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);
    this.isTouch =
      'ontouchstart' in window ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    this.reducedMotion =
      Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    this.hardwareCores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
    this.deviceMemoryGb = (typeof navigator !== 'undefined' && navigator.deviceMemory) || null;
    this.devicePixelRatio = window.devicePixelRatio || 1;

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.orientation = 'landscape';
    this.deviceType = 'desktop'; // 'phone' | 'tablet' | 'desktop'
    this.isPhone = false;
    this.isTablet = false;
    this.isMobile = false;

    this._resizeTimer = 0;
    this._isUnfocused = false;
    this._onResize = this._scheduleResize.bind(this);
    this._onOrientationChange = this._handleOrientationChange.bind(this);
    this._onVisibility = this._handleVisibility.bind(this);
    this._onWindowBlur = this._handleBlur.bind(this);
    this._onWindowFocus = this._handleFocus.bind(this);
    this._resizeObserver = null;
    this._motionQuery = null;
    this._onMotionChange = (e) => {
      this.reducedMotion = Boolean(e.matches);
      this.eventBus.emit('platform:resize', this.getInfo());
    };

    this._recomputeMetrics();
  }

  init() {
    this._updateBodyClasses();
    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('orientationchange', this._onOrientationChange, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', this._onResize, { passive: true });
    }
    document.addEventListener('visibilitychange', this._onVisibility);
    window.addEventListener('blur', this._onWindowBlur);
    window.addEventListener('focus', this._onWindowFocus);
    window.addEventListener('pagehide', this._onWindowBlur);
    window.addEventListener('pageshow', this._onWindowFocus);

    if (window.matchMedia) {
      this._motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (this._motionQuery.addEventListener) {
        this._motionQuery.addEventListener('change', this._onMotionChange);
      }
    }

    if (typeof ResizeObserver !== 'undefined' && this.mountEl) {
      this._resizeObserver = new ResizeObserver(() => this._scheduleResize());
      this._resizeObserver.observe(this.mountEl);
    }
  }

  dispose() {
    window.clearTimeout(this._resizeTimer);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onOrientationChange);
    if (window.visualViewport) {
      window.visualViewport.removeEventListener('resize', this._onResize);
    }
    document.removeEventListener('visibilitychange', this._onVisibility);
    window.removeEventListener('blur', this._onWindowBlur);
    window.removeEventListener('focus', this._onWindowFocus);
    window.removeEventListener('pagehide', this._onWindowBlur);
    window.removeEventListener('pageshow', this._onWindowFocus);
    if (this._motionQuery && this._motionQuery.removeEventListener) {
      this._motionQuery.removeEventListener('change', this._onMotionChange);
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
  }

  _recomputeMetrics() {
    const vv = window.visualViewport;
    const rect = this.mountEl ? this.mountEl.getBoundingClientRect() : null;
    const rawW = rect && rect.width > 0 ? rect.width : vv ? vv.width : window.innerWidth;
    const rawH = rect && rect.height > 0 ? rect.height : vv ? vv.height : window.innerHeight;

    this.width = Math.max(1, Math.round(rawW));
    this.height = Math.max(1, Math.round(rawH));
    this.orientation = this.width >= this.height ? 'landscape' : 'portrait';
    this.devicePixelRatio = window.devicePixelRatio || 1;

    const minDim = Math.min(this.width, this.height);
    const maxDim = Math.max(this.width, this.height);
    const isCoarsePointer =
      window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    const tabletUA = /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(this.ua);
    const phoneUA = /iPhone|iPod|Android.*Mobile|Windows Phone|BlackBerry/i.test(this.ua);

    if (phoneUA || (!tabletUA && minDim < 560 && (this.isTouch || maxDim < 940))) {
      this.deviceType = 'phone';
    } else if (
      tabletUA ||
      ((this.isTouch || isCoarsePointer) && minDim >= 560 && maxDim <= 1440)
    ) {
      this.deviceType = 'tablet';
    } else if (this.width < 768) {
      this.deviceType = 'phone';
    } else {
      this.deviceType = 'desktop';
    }

    this.isPhone = this.deviceType === 'phone';
    this.isTablet = this.deviceType === 'tablet';
    // Keep isMobile true for compact handsets; tablets get dedicated tablet scaling
    this.isMobile = this.isPhone || (this.isTablet && minDim < 680);
  }

  /**
   * Computes a device-appropriate initial graphics tier ('low' | 'medium' | 'high')
   * tailored for smooth stable FPS on mid-range Android phones and tablets.
   */
  recommendQuality(gpuRendererName = '') {
    const gpu = String(gpuRendererName || '');

    const veryLowGpu =
      /Adreno\s*(3\d\d|4\d\d|50\d|51\d|610|612)|Mali-(4\d\d|T[678]\d\d|G31|G51|G52)|PowerVR\s*(GE8|GX6|SGX)/i.test(
        gpu
      );
    const midRangeGpu =
      /Adreno\s*(5[2-9]\d|61[5-9]|62\d|63\d|64\d|65\d|710|720)|Mali-G(57|68|71|72|76|77|78)|Apple\s*A(9|10|11|12)/i.test(
        gpu
      );

    if (veryLowGpu) return 'low';
    if (this.deviceMemoryGb !== null && this.deviceMemoryGb <= 2) return 'low';
    if (this.hardwareCores <= 2) return 'low';

    if (this.isPhone) {
      if (this.isAndroid && (midRangeGpu || (this.deviceMemoryGb !== null && this.deviceMemoryGb <= 4))) {
        return 'medium';
      }
      if (this.deviceMemoryGb !== null && this.deviceMemoryGb <= 3) return 'low';
      return 'medium';
    }

    if (this.isTablet) {
      if (midRangeGpu || (this.deviceMemoryGb !== null && this.deviceMemoryGb <= 4)) {
        return 'medium';
      }
      return this.devicePixelRatio >= 2 && this.hardwareCores >= 6 ? 'high' : 'medium';
    }

    if (midRangeGpu) return 'medium';
    return 'high';
  }

  getInfo() {
    return {
      width: this.width,
      height: this.height,
      aspect: this.width / Math.max(1, this.height),
      orientation: this.orientation,
      deviceType: this.deviceType,
      isPhone: this.isPhone,
      isTablet: this.isTablet,
      isMobile: this.isMobile,
      isTouch: this.isTouch,
      isAndroid: this.isAndroid,
      isIOS: this.isIOS,
      reducedMotion: this.reducedMotion,
      devicePixelRatio: this.devicePixelRatio,
    };
  }

  _updateBodyClasses() {
    const body = document.body;
    body.classList.toggle('is-portrait', this.orientation === 'portrait');
    body.classList.toggle('is-landscape', this.orientation === 'landscape');
    body.classList.toggle('is-phone', this.isPhone);
    body.classList.toggle('is-tablet', this.isTablet);
    body.classList.toggle('is-mobile', this.isMobile);
    body.classList.toggle('is-desktop', this.deviceType === 'desktop');
    body.classList.toggle('is-touch', this.isTouch);
  }

  _scheduleResize() {
    window.clearTimeout(this._resizeTimer);
    this._applyResize();
    // Follow-up pass catches late Android/iOS browser chrome settling
    this._resizeTimer = window.setTimeout(() => this._applyResize(), 120);
  }

  _handleOrientationChange() {
    window.clearTimeout(this._resizeTimer);
    this._applyResize();
    // Mobile browsers often report stale innerHeight until 180–300ms after rotation
    this._resizeTimer = window.setTimeout(() => this._applyResize(), 220);
  }

  _applyResize() {
    const prevW = this.width;
    const prevH = this.height;
    const prevOri = this.orientation;
    const prevType = this.deviceType;

    this._recomputeMetrics();
    this._updateBodyClasses();

    if (
      prevW !== this.width ||
      prevH !== this.height ||
      prevOri !== this.orientation ||
      prevType !== this.deviceType
    ) {
      this.eventBus.emit('platform:resize', this.getInfo());
    }
  }

  _handleBlur() {
    if (this._isUnfocused) return;
    this._isUnfocused = true;
    this.eventBus.emit('platform:hidden');
  }

  _handleFocus() {
    if (document.hidden || !this._isUnfocused) return;
    this._isUnfocused = false;
    this.eventBus.emit('platform:visible');
  }

  _handleVisibility() {
    if (document.hidden) {
      this._handleBlur();
    } else {
      this._handleFocus();
    }
  }
}
