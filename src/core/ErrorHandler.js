/**
 * Centralized runtime and WebGL error handler with safe fallback reporting.
 */
export class ErrorHandler {
  constructor(eventBus) {
    this.eventBus = eventBus;
    this._installed = false;
    this._onWindowError = this._handleWindowError.bind(this);
    this._onRejection = this._handleUnhandledRejection.bind(this);
    this.lastError = null;
  }

  install() {
    if (this._installed) return;
    this._installed = true;
    window.addEventListener('error', this._onWindowError);
    window.addEventListener('unhandledrejection', this._onRejection);
  }

  uninstall() {
    if (!this._installed) return;
    this._installed = false;
    window.removeEventListener('error', this._onWindowError);
    window.removeEventListener('unhandledrejection', this._onRejection);
  }

  report(error, context = 'Runtime', source = '') {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'An unexpected rendering error occurred.';

    // Ignore benign browser warnings, blocked third-party scripts/SDKs, extensions & autoplay rejections
    if (
      /ResizeObserver|WebSocket|vite|^Script error\.?$|NotAllowedError|AbortError|crazygames|fonts\.googleapis|chrome-extension|moz-extension/i.test(
        `${message} ${source}`
      )
    ) {
      return;
    }

    this.lastError = { message, context, timestamp: Date.now() };
    console.error(`[CricketBlitz3D:${context}]`, error);
    this.eventBus.emit('app:error', this.lastError);
  }

  _handleWindowError(event) {
    if (!event) return;
    this.report(event.error || event.message, 'Window', event.filename || '');
  }

  _handleUnhandledRejection(event) {
    if (!event) return;
    this.report(event.reason, 'Promise');
  }
}
