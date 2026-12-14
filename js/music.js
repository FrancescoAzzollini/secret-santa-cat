// Background music synthesised in the browser, so no audio file ships with the game:
// a slow jazz waltz arrangement of "Silent Night" (public domain) over a crackling fire.
var Music = (function () {
  var EIGHTH = 0.43;
  var LOOKAHEAD = 0.6;
  var VOLUME = 0.35;

  // Bass root and a rootless jazz voicing (MIDI note numbers).
  var CHORDS = {
    Cmaj9: { bass: 36, notes: [52, 55, 59, 62] },
    C69: { bass: 36, notes: [52, 57, 62, 67] },
    Dm9: { bass: 38, notes: [53, 57, 60, 64] },
    G13: { bass: 43, notes: [53, 57, 59, 64] },
    G7b9: { bass: 43, notes: [53, 56, 59, 65] },
    Fmaj9: { bass: 41, notes: [57, 60, 64, 67] },
    A13: { bass: 45, notes: [55, 61, 64, 66] },
    Am9: { bass: 45, notes: [55, 59, 60, 64] },
  };

  // One chord per 6/8 bar, two where a bar is split.
  var BARS = [
    ["Cmaj9"], ["C69"], ["Cmaj9"], ["A13"],
    ["Dm9"], ["G13"], ["Cmaj9"], ["C69"],
    ["Fmaj9"], ["Fmaj9"], ["Cmaj9"], ["A13"],
    ["Fmaj9"], ["Dm9"], ["Cmaj9"], ["A13"],
    ["Dm9"], ["G7b9"], ["Cmaj9"], ["Am9"],
    ["Dm9", "G13"], ["Dm9", "G7b9"], ["Cmaj9"], ["C69"],
  ];

  // Melody as [MIDI note, length in eighths]; 0 is a rest.
  var MELODY = [
    [67, 3], [69, 1], [67, 2], [64, 6], [67, 3], [69, 1], [67, 2], [64, 6],
    [74, 4], [74, 2], [71, 6], [72, 4], [72, 2], [67, 6],
    [69, 4], [69, 2], [72, 3], [71, 1], [69, 2], [67, 3], [69, 1], [67, 2], [64, 6],
    [69, 4], [69, 2], [72, 3], [71, 1], [69, 2], [67, 3], [69, 1], [67, 2], [64, 6],
    [74, 4], [74, 2], [77, 3], [74, 1], [71, 2], [72, 6], [76, 6],
    [72, 3], [67, 1], [64, 2], [67, 3], [65, 1], [62, 2], [60, 6], [0, 6],
  ];

  var ac = null;
  var master = null;
  var bus = null;
  var noise = null;
  var timer = null;
  var step = 0;
  var nextTime = 0;
  var melodyAt = [];
  var muted = false;

  function freq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function buildMelodyIndex() {
    var at = 0;
    for (var i = 0; i < MELODY.length; i++) {
      melodyAt[at] = MELODY[i];
      at += MELODY[i][1];
    }
  }

  function makeNoise() {
    var length = ac.sampleRate * 2;
    var buffer = ac.createBuffer(1, length, ac.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function envelope(gain, t, peak, attack, decay) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  // Soft electric piano: a sine with a quickly fading bell partial.
  function keys(midi, t, peak, decay) {
    var f = freq(midi);
    var g = ac.createGain();
    envelope(g, t, peak, 0.012, decay);
    g.connect(bus);
    var body = ac.createOscillator();
    body.type = "sine";
    body.frequency.value = f;
    body.connect(g);
    var bell = ac.createOscillator();
    var bellGain = ac.createGain();
    bell.type = "sine";
    bell.frequency.value = f * 4;
    envelope(bellGain, t, peak * 0.25, 0.005, 0.25);
    bell.connect(bellGain);
    bellGain.connect(bus);
    body.start(t);
    bell.start(t);
    body.stop(t + decay + 0.1);
    bell.stop(t + 0.4);
  }

  // Vibraphone-like lead with a gentle tremolo.
  function vibes(midi, t, length) {
    var g = ac.createGain();
    envelope(g, t, 0.11, 0.01, Math.max(0.8, length * 1.4));
    var trem = ac.createOscillator();
    var tremDepth = ac.createGain();
    trem.frequency.value = 5.2;
    tremDepth.gain.value = 0.025;
    trem.connect(tremDepth);
    tremDepth.connect(g.gain);
    var osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq(midi + 12);
    osc.connect(g);
    g.connect(bus);
    var end = t + Math.max(0.8, length * 1.4) + 0.1;
    osc.start(t);
    trem.start(t);
    osc.stop(end);
    trem.stop(end);
  }

  function bass(midi, t, length) {
    var g = ac.createGain();
    envelope(g, t, 0.28, 0.008, length);
    var osc = ac.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = freq(midi);
    var tone = ac.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 500;
    osc.connect(tone);
    tone.connect(g);
    g.connect(bus);
    osc.start(t);
    osc.stop(t + length + 0.1);
  }

  function brush(t, peak, length) {
    var src = ac.createBufferSource();
    src.buffer = noise;
    var band = ac.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 5200;
    band.Q.value = 0.7;
    var g = ac.createGain();
    envelope(g, t, peak, 0.02, length);
    src.connect(band);
    band.connect(g);
    g.connect(bus);
    src.start(t, Math.random() * 1.5);
    src.stop(t + length + 0.05);
  }

  function crackle(t) {
    var src = ac.createBufferSource();
    src.buffer = noise;
    var band = ac.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 1400 + Math.random() * 3200;
    band.Q.value = 1.5;
    var g = ac.createGain();
    var peak = 0.05 + Math.random() * Math.random() * 0.35;
    envelope(g, t, peak, 0.002, 0.015 + Math.random() * 0.05);
    src.connect(band);
    band.connect(g);
    g.connect(master);
    src.start(t, Math.random() * 1.9);
    src.stop(t + 0.1);
  }

  function fireBed() {
    var src = ac.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    var low = ac.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 320;
    var g = ac.createGain();
    g.gain.value = 0.06;
    src.connect(low);
    low.connect(g);
    g.connect(master);
    src.start();
  }

  function scheduleStep(n, t) {
    var barCount = BARS.length;
    var inBar = n % 6;
    var bar = Math.floor(n / 6) % barCount;
    var chords = BARS[bar];
    var chord = CHORDS[chords.length > 1 && inBar >= 3 ? chords[1] : chords[0]];

    if (inBar === 0 || (inBar === 3 && chords.length > 1)) {
      for (var i = 0; i < chord.notes.length; i++) keys(chord.notes[i], t + i * 0.012, 0.05, EIGHTH * 5);
    } else if (inBar === 3) {
      for (var j = 1; j < chord.notes.length; j++) keys(chord.notes[j], t, 0.028, EIGHTH * 2.5);
    }

    if (inBar === 0) bass(chord.bass, t, EIGHTH * 2.6);
    else if (inBar === 3) bass(chord.bass + 7, t, EIGHTH * 2.4);
    else if (inBar === 5 && Math.random() < 0.5) bass(chord.bass + 5, t, EIGHTH * 0.9);

    brush(t, inBar === 0 || inBar === 3 ? 0.035 : 0.016, inBar === 0 ? EIGHTH * 1.6 : EIGHTH * 0.6);

    var note = melodyAt[n % (barCount * 6)];
    if (note && note[0]) vibes(note[0], t, note[1] * EIGHTH);
  }

  function tick() {
    var now = ac.currentTime;
    if (nextTime < now) nextTime = now + 0.05;
    while (nextTime < now + LOOKAHEAD) {
      if (!muted) {
        scheduleStep(step, nextTime);
        var pops = Math.random() < 0.7 ? 1 : 2;
        for (var p = 0; p < pops; p++) crackle(nextTime + Math.random() * EIGHTH);
      }
      step++;
      nextTime += step % 2 ? EIGHTH * 1.08 : EIGHTH * 0.92;
    }
  }

  function start(context) {
    if (ac || !context) return;
    ac = context;
    noise = makeNoise();
    buildMelodyIndex();
    master = ac.createGain();
    master.gain.value = muted ? 0 : VOLUME;
    master.connect(ac.destination);
    var warm = ac.createBiquadFilter();
    warm.type = "lowpass";
    warm.frequency.value = 3800;
    var echo = ac.createDelay(1);
    echo.delayTime.value = 0.27;
    var feedback = ac.createGain();
    feedback.gain.value = 0.28;
    var wet = ac.createGain();
    wet.gain.value = 0.22;
    bus = ac.createGain();
    bus.connect(warm);
    warm.connect(master);
    warm.connect(echo);
    echo.connect(feedback);
    feedback.connect(echo);
    echo.connect(wet);
    wet.connect(master);
    fireBed();
    nextTime = ac.currentTime + 0.1;
    timer = setInterval(tick, 50);
    tick();
  }

  function setMuted(value) {
    muted = value;
    if (master) master.gain.setTargetAtTime(muted ? 0 : VOLUME, ac.currentTime, 0.08);
  }

  return {
    start: start,
    setMuted: setMuted,
    isMuted: function () { return muted; },
  };
})();
