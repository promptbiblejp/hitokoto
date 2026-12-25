/**
 * A stand-in for the browser's SpeechSynthesisUtterance: it holds what the page set.
 */
export class StubUtterance {
  /**
   * :param text: The text to read.
   */
  constructor(text) {
    this.text = text;
    this.lang = "";
    this.voice = null;
    this.rate = 1;
    this.onstart = null;
    this.onend = null;
    this.onerror = null;
  }
}

/**
 * A stand-in for the browser's speechSynthesis. It plays nothing: it records each
 * utterance handed to it, and the test says what the engine reports.
 */
export class StubSynth {
  /** A Japanese voice on the device, as Windows lists it. */
  static AYUMI = {
    name: "Microsoft Ayumi - Japanese (Japan)",
    lang: "ja-JP",
    localService: true,
    default: true,
  };

  /** Another Japanese voice on the device that is not the default. */
  static HARUKA = {
    name: "Microsoft Haruka - Japanese (Japan)",
    lang: "ja-JP",
    localService: true,
    default: false,
  };

  /** A Japanese voice that an online service reads, with the language as some phones write it. */
  static ONLINE = {
    name: "Online Japanese",
    lang: "ja_JP",
    localService: false,
    default: false,
  };

  /** A voice for another language. */
  static ENGLISH = {
    name: "Microsoft Zira - English (United States)",
    lang: "en-US",
    localService: true,
    default: false,
  };

  /**
   * :param voices: The voices to list.
   * :param behaviour: What speak() does: "play" reports the start at once, "silent"
   *   reports nothing, "reads-unreported" reads without reporting the start, "end-only"
   *   reports only the end, "throw" throws, and any other word is reported as that error,
   *   such as "not-allowed".
   * :param emptyLists: How many times getVoices() gives an empty list first, as a
   *   browser that is still loading its voices does.
   */
  constructor(voices, behaviour = "play", emptyLists = 0) {
    this.voices = voices;
    this.behaviour = behaviour;
    this.emptyLists = emptyLists;
    this.spoken = [];
    this.cancelled = 0;
    this.speaking = false;
    this.pending = false;
    this.playing = null;
  }

  /**
   * List the voices.
   *
   * :return: The voices, or an empty list while the stand-in is "still loading".
   */
  getVoices() {
    if (this.emptyLists > 0) {
      this.emptyLists -= 1;
      return [];
    }
    return this.voices;
  }

  /**
   * Record an utterance and report what the behaviour says.
   *
   * :param utterance: The utterance the page made.
   */
  speak(utterance) {
    this.spoken.push(utterance);
    if (this.behaviour === "throw") {
      throw new Error("The engine is broken.");
    }
    if (this.behaviour === "play") {
      this.speaking = true;
      this.playing = utterance;
      utterance.onstart({});
    } else if (this.behaviour === "reads-unreported") {
      this.speaking = true;
      this.playing = utterance;
    } else if (this.behaviour === "end-only") {
      utterance.onend({});
    } else if (this.behaviour !== "silent") {
      utterance.onerror({error: this.behaviour});
    }
  }

  /**
   * Stop what is playing, and tell its utterance so, as a browser does.
   */
  cancel() {
    this.cancelled += 1;
    const stopped = this.playing;
    this.speaking = false;
    this.playing = null;
    if (stopped) {
      stopped.onerror({error: "interrupted"});
    }
  }

  /**
   * Report that the utterance that is playing has finished.
   */
  finish() {
    const done = this.playing;
    this.speaking = false;
    this.playing = null;
    if (done) {
      done.onend({});
    }
  }

  /**
   * Return the last utterance handed to the engine.
   *
   * :return: The utterance, or null when nothing was handed over.
   */
  last() {
    return this.spoken.length ? this.spoken[this.spoken.length - 1] : null;
  }
}
