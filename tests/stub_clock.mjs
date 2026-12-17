/**
 * A clock that always gives the same moment, so tests with dates pass on any day.
 *
 * The page's study record takes a clock function. Give it StubClock.now.
 */
export class StubClock {
  /**
   * The pinned moment: Saturday 14 March 2026, 09:30, local time.
   *
   * :return: A new Date for that moment.
   */
  static now() {
    return new Date(2026, 2, 14, 9, 30, 0);
  }
}
