/**
 * A stand-in for the browser's MutationObserver, so page code that watches the chat for
 * new replies can be imported under Node.
 *
 * It keeps the callback and never calls it: nothing changes the stand-in page by itself.
 * Set globalThis.MutationObserver to this class before the page script loads.
 */
export class StubObserver {
  /**
   * Create an observer.
   *
   * :param callback: The function a browser would call after each change.
   */
  constructor(callback) {
    this.callback = callback;
    this.targets = [];
  }

  /**
   * Record the element the page asked to watch.
   *
   * :param target: The element.
   * :param options: What to watch, as the page gave it.
   */
  observe(target, options) {
    this.targets.push({
      target: target,
      options: options,
    });
  }

  /**
   * Stop watching.
   */
  disconnect() {
    this.targets = [];
  }
}
