// The page's voice. It hands a phrase's text to the speech engine the browser already has,
// and reports whether the engine started. Hitokoto ships no recordings, so what the
// visitor hears is their own device. No DOM here: the page calls this only from a press
// on a Listen button, and the tests call it with a stand-in engine. A refusal is returned
// as {ok: false, reason}; nothing is thrown. The reason REPLACED is not a problem to show:
// the visitor pressed another Listen first.

export class Voice {
  static LANG = "ja-JP";
  static RATE = { normal: 1, slow: 0.7 };
  // How long to wait for the browser to list its voices, and for the engine to start.
  static VOICES_WAIT_MS = 1500;
  static START_WAIT_MS = 3000;
  static ONLINE_START_WAIT_MS = 8000;
  static POLL_MS = 100;
  // How often to ask an engine that is reading whether it still is.
  static WATCH_MS = 500;

  static NO_ENGINE = "This browser cannot read text aloud. The romaji under each phrase shows how to say it.";
  static NO_JAPANESE_VOICE = "This device has no Japanese voice, so the page cannot read the phrase aloud. A Japanese voice can be added in the device's language or speech settings. Until then, the romaji under each phrase shows how to say it.";
  static BLOCKED = "The browser did not allow the sound. Check that this site may play sound, then press Listen again.";
  static NOT_STARTED = "The device's voice did not start. Press Listen again. If it stays silent, check the device's sound and its speech settings.";
  static REPLACED = "Another phrase started before this one could play.";
  static OFFLINE = "The device's online voice could not be reached. Check the connection, or use the romaji under the phrase.";
  static FAILED = "The device's voice could not play the phrase. The romaji under the phrase shows how to say it.";

  /**
   * :param synth: The browser's speechSynthesis, or null where there is none.
   * :param Utterance: The browser's SpeechSynthesisUtterance class, or null.
   * :param waits: {voicesMs, startMs, onlineStartMs} to replace the waits above, for tests.
   */
  constructor(synth, Utterance, waits = {}) {
    this.synth = synth || null;
    this.Utterance = Utterance || null;
    this.voicesMs = Number.isFinite(waits.voicesMs) ? waits.voicesMs : Voice.VOICES_WAIT_MS;
    this.startMs = Number.isFinite(waits.startMs) ? waits.startMs : Voice.START_WAIT_MS;
    this.onlineStartMs = Number.isFinite(waits.onlineStartMs) ? waits.onlineStartMs : Voice.ONLINE_START_WAIT_MS;
    // The utterance being read. Some browsers drop an utterance nobody holds before its
    // events arrive.
    this.current = null;
    // Some browsers load their voices only after the first request for them.
    this.listVoices();
  }

  /** The voices the browser lists now. Empty when there is no engine or it is still loading. */
  listVoices() {
    if (!this.synth) {
      return [];
    }
    try {
      return Array.from(this.synth.getVoices() || []);
    } catch (error) {
      return [];
    }
  }

  /** Some phones write the language as ja_JP. */
  static isJapanese(voice) {
    return Boolean(voice) && typeof voice.lang === "string" && voice.lang.replace("_", "-").toLowerCase().startsWith("ja");
  }

  /**
   * The Japanese voice to use: one on the device before an online one, so the phrase's
   * text stays on the device where it can, and the device's default voice first.
   *
   * :param voices: The voices the browser lists.
   * :return: The voice, or null when none is Japanese.
   */
  static pick(voices) {
    const score = (voice) => (voice.localService === false ? 0 : 2) + (voice.default ? 1 : 0);
    let best = null;
    for (const voice of voices) {
      if (Voice.isJapanese(voice) && (best === null || score(voice) > score(best))) {
        best = voice;
      }
    }
    return best;
  }

  /** The reason to give for an error the engine reports. */
  static reasonFor(error) {
    if (error === "not-allowed") {
      return Voice.BLOCKED;
    }
    if (error === "canceled" || error === "interrupted") {
      return Voice.REPLACED;
    }
    if (error === "language-unavailable" || error === "voice-unavailable") {
      return Voice.NO_JAPANESE_VOICE;
    }
    if (error === "network") {
      return Voice.OFFLINE;
    }
    return Voice.FAILED;
  }

  /**
   * Read text aloud. When the voices are already listed, the engine's speak() is called
   * before this returns: some phones start sound only inside the visitor's own tap.
   *
   * :param text: The text to read.
   * :param options: {slow}.
   * :return: A promise of {ok: true, voice, speed, finished} once the engine starts, where
   *   finished is a promise that resolves when it stops; or of {ok: false, reason}.
   */
  speak(text, options = {}) {
    if (!this.synth || !this.Utterance) {
      return Promise.resolve({ ok: false, reason: Voice.NO_ENGINE });
    }
    const listed = this.listVoices();
    if (listed.length > 0) {
      return this.start(text, options, listed);
    }
    return this.waitForVoices().then((voices) => this.start(text, options, voices));
  }

  /** Wait until the browser lists a voice, or until the wait is over. */
  waitForVoices() {
    return new Promise((resolve) => {
      let waited = 0;
      const look = () => {
        const voices = this.listVoices();
        if (voices.length > 0 || waited >= this.voicesMs) {
          resolve(voices);
          return;
        }
        waited += Voice.POLL_MS;
        setTimeout(look, Voice.POLL_MS);
      };
      look();
    });
  }

  start(text, options, voices) {
    const voice = Voice.pick(voices);
    if (!voice) {
      return Promise.resolve({ ok: false, reason: Voice.NO_JAPANESE_VOICE });
    }
    const slow = Boolean(options.slow);
    let utterance = null;
    try {
      utterance = new this.Utterance(text);
      utterance.lang = Voice.LANG;
      utterance.voice = voice;
      utterance.rate = slow ? Voice.RATE.slow : Voice.RATE.normal;
    } catch (error) {
      return Promise.resolve({ ok: false, reason: Voice.FAILED });
    }
    return new Promise((resolve) => {
      let settled = false;
      let finish = null;
      const finished = new Promise((done) => {
        finish = done;
      });
      let timer = null;
      let watch = null;
      const settle = (result) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(result);
        }
      };
      const stop = () => {
        clearInterval(watch);
        if (this.current === utterance) {
          this.current = null;
        }
        finish();
      };
      const begin = () => {
        settle({ ok: true, voice: voice.name, speed: slow ? "slow" : "normal", finished });
        // Some engines never report the end. Once this one says it is no longer reading,
        // or reads something newer, this utterance is over.
        if (watch === null && typeof this.synth.speaking === "boolean") {
          watch = setInterval(() => {
            if (this.current !== utterance || (!this.synth.speaking && !this.synth.pending)) {
              stop();
            }
          }, Voice.WATCH_MS);
          if (watch && typeof watch.unref === "function") {
            watch.unref();
          }
        }
      };
      timer = setTimeout(() => {
        // The engine reported nothing in time.
        if (this.current !== utterance) {
          // A newer phrase took its place, and the engine did not say so.
          settle({ ok: false, reason: Voice.REPLACED });
          stop();
          return;
        }
        if (this.synth.speaking === true) {
          // It is reading, and reports only the end: let it finish.
          begin();
          return;
        }
        // Take the utterance back, so it cannot start later without the page saying so.
        try {
          this.synth.cancel();
        } catch (error) {
          // Nothing to take back.
        }
        settle({ ok: false, reason: Voice.NOT_STARTED });
        stop();
      }, voice.localService === false ? this.onlineStartMs : this.startMs);
      utterance.onstart = begin;
      // An engine that reports only the end still read it.
      utterance.onend = () => {
        begin();
        stop();
      };
      utterance.onerror = (event) => {
        settle({ ok: false, reason: Voice.reasonFor(event && event.error) });
        stop();
      };
      try {
        // Stop a phrase that is still playing: the newest request wins.
        if (this.synth.speaking || this.synth.pending) {
          this.synth.cancel();
        }
        this.current = utterance;
        this.synth.speak(utterance);
      } catch (error) {
        settle({ ok: false, reason: Voice.FAILED });
        stop();
      }
    });
  }
}
