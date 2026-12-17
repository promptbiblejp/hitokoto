/**
 * A stand-in for the browser's localStorage, so a test can read the record the page
 * stores.
 *
 * It keeps strings by key, as localStorage does.
 */
export class StubStorage {
  /**
   * Create an empty store.
   */
  constructor() {
    this.items = new Map();
  }

  /**
   * Read a stored string.
   *
   * :param key: The key.
   * :return: The string, or null when nothing is stored under the key.
   */
  getItem(key) {
    return this.items.has(key) ? this.items.get(key) : null;
  }

  /**
   * Store a string.
   *
   * :param key: The key.
   * :param value: The value, which is stored as a string.
   */
  setItem(key, value) {
    this.items.set(key, String(value));
  }

  /**
   * Remove a stored string.
   *
   * :param key: The key.
   */
  removeItem(key) {
    this.items.delete(key);
  }

  /**
   * Read a stored record as data.
   *
   * :param key: The key.
   * :return: The parsed record, or null when nothing is stored under the key.
   */
  record(key) {
    const text = this.getItem(key);
    return text === null ? null : JSON.parse(text);
  }
}
