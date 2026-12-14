(function () {
  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  var miaoEl = document.getElementById("miao");
  var muteButton = document.querySelector('[data-action="music"]');
  var loadError = "";
  var ready = false;
  var images = {};

  var index = 0;
  var slideX = 0;
  var action = null;
  var reaction = null;
  var pawPrint = null;
  var audioCtx = null;
  var audioOn = false;
  var viewW = 0;
  var viewH = 0;
  var pixel = 4;
  var last = 0;

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth;
    var h = window.innerHeight;
    var bw = Math.floor(w * dpr);
    var bh = Math.floor(h * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    viewW = w;
    viewH = h;
    pixel = Math.max(2, Math.round(Math.min(w, h) / 380));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function ensureAudio() {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended") audioCtx.resume();
    audioOn = true;
    Music.start(audioCtx);
    return audioCtx;
  }

  function setMusicMuted(muted) {
    Music.setMuted(muted);
    if (muteButton) muteButton.textContent = muted ? "Music off" : "Music on";
    try {
      localStorage.setItem("secretSantaCatMusicMuted", muted ? "1" : "0");
    } catch (err) {
      /* storage can be blocked; the choice then lasts for this visit only */
    }
  }

  function toggleMusic() {
    ensureAudio();
    setMusicMuted(!Music.isMuted());
  }

  try {
    setMusicMuted(localStorage.getItem("secretSantaCatMusicMuted") === "1");
  } catch (err) {
    setMusicMuted(false);
  }

  function playMiao() {
    if (!miaoEl) return;
    audioOn = true;
    try {
      miaoEl.currentTime = 0;
      var pending = miaoEl.play();
      if (pending && pending.catch) pending.catch(function () {});
    } catch (err) {
      /* autoplay can reject before the first gesture */
    }
  }

  function playSlap() {
    var ac = ensureAudio();
    if (!ac) return;
    var t = ac.currentTime;
    var length = Math.floor(ac.sampleRate * 0.09);
    var buffer = ac.createBuffer(1, length, ac.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 1.6);
    }
    var src = ac.createBufferSource();
    src.buffer = buffer;
    var filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1100;
    var gain = ac.createGain();
    gain.gain.setValueAtTime(0.45, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(t);
  }

  // Sleigh bells: three shakes, each a cluster of small bells with inharmonic partials.
  function playJingle() {
    var ac = ensureAudio();
    if (!ac) return;
    var t0 = ac.currentTime + 0.01;
    var out = ac.createGain();
    out.gain.value = 0.32;
    var bright = ac.createBiquadFilter();
    bright.type = "highpass";
    bright.frequency.value = 1800;
    bright.connect(out);
    out.connect(ac.destination);
    var partials = [1, 2.76, 5.4, 8.93];
    for (var shake = 0; shake < 3; shake++) {
      var shakeAt = t0 + shake * 0.16;
      var bells = shake === 2 ? 9 : 6;
      for (var b = 0; b < bells; b++) {
        var t = shakeAt + Math.random() * 0.07;
        var base = 2600 + Math.random() * 1600;
        var level = (0.5 + Math.random() * 0.5) * (shake === 2 ? 1 : 0.75);
        for (var p = 0; p < partials.length; p++) {
          if (base * partials[p] > 16000) break;
          var osc = ac.createOscillator();
          var g = ac.createGain();
          var decay = (shake === 2 ? 0.5 : 0.22) / (1 + p * 0.6);
          osc.type = "sine";
          osc.frequency.value = base * partials[p];
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime((0.09 * level) / (1 + p), t + 0.002);
          g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
          osc.connect(g);
          g.connect(bright);
          osc.start(t);
          osc.stop(t + decay + 0.02);
        }
      }
    }
  }

  function shift(dir) {
    ensureAudio();
    index = (index + dir + PEOPLE.length) % PEOPLE.length;
    slideX = dir * Math.min(240, viewW * 0.3);
  }

  function startAction(type) {
    ensureAudio();
    if (type === "miao") playMiao();
    if (type === "flip") playJingle();
    action = { type: type, t0: performance.now(), fired: false };
  }

  function onKey(event) {
    if (event.repeat) return;
    var key = event.key.toLowerCase();
    if (key === "arrowleft" || key === "a") shift(-1);
    else if (key === "arrowright" || key === "d") shift(1);
    else if (key === "s" || key === " ") startAction("slap");
    else if (key === "f") startAction("flip");
    else if (key === "m") startAction("miao");
    else if (key === "n") toggleMusic();
    else return;
    event.preventDefault();
  }

  document.querySelectorAll("[data-action]").forEach(function (button) {
    button.addEventListener("click", function () {
      button.blur();
      var name = button.getAttribute("data-action");
      if (name === "prev") shift(-1);
      else if (name === "next") shift(1);
      else if (name === "music") toggleMusic();
      else startAction(name);
    });
  });

  window.addEventListener("keydown", function (event) {
    var key = event.key.toLowerCase();
    if (
      key === "arrowleft" ||
      key === "arrowright" ||
      key === "a" ||
      key === "d" ||
      key === "s" ||
      key === " " ||
      key === "f" ||
      key === "m" ||
      key === "n"
    ) {
      event.preventDefault();
    }
    onKey(event);
  });

  canvas.addEventListener("pointerdown", function () {
    ensureAudio();
  });

  function snap(n) {
    return Math.round(n / pixel) * pixel;
  }


  var ART = {
    room: "sprites/room.jpg",
    hat: "sprites/hat.png",
    pawRest: "sprites/paw-rest.png",
    pawFlip: "sprites/paw-flip.png",
    jumpers: [
      "sprites/jumper-1.png",
      "sprites/jumper-2.png",
      "sprites/jumper-3.png",
      "sprites/jumper-4.png",
    ],
  };

  // Spots in room.jpg, as fractions of its width and height.
  var ROOM_HEARTH = 0.875;
  var ROOM_FIRE = { x: 0.5, top: 0.4, bottom: 0.78, w: 0.17 };

  function art(src) {
    var img = images[src];
    return img && img.naturalWidth ? img : null;
  }

  function roomBox() {
    var img = art(ART.room);
    var iw = img ? img.naturalWidth : 16;
    var ih = img ? img.naturalHeight : 9;
    var scale = Math.max(viewW / iw, viewH / ih);
    var w = iw * scale;
    var h = ih * scale;
    return { x: (viewW - w) / 2, y: (viewH - h) * 0.6, w: w, h: h };
  }

  function sceneUnit() {
    return Math.min(roomBox().h, viewH);
  }

  function drawEmbers(box, now) {
    var fx = box.x + box.w * ROOM_FIRE.x;
    var top = box.y + box.h * ROOM_FIRE.top;
    var bottom = box.y + box.h * ROOM_FIRE.bottom;
    var spread = box.w * ROOM_FIRE.w;
    var size = Math.max(2, Math.round(box.w / 320));

    var flicker = 0.16 + 0.07 * Math.sin(now / 90) + 0.05 * Math.sin(now / 37);
    var glow = ctx.createRadialGradient(fx, bottom, size, fx, (top + bottom) / 2, spread * 1.6);
    glow.addColorStop(0, "rgba(255, 170, 60, " + flicker.toFixed(3) + ")");
    glow.addColorStop(1, "rgba(255, 120, 30, 0)");
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = glow;
    ctx.fillRect(fx - spread * 2, top - spread, spread * 4, bottom - top + spread * 2);
    ctx.restore();

    var i;
    for (i = 0; i < 22; i++) {
      var phase = (now / 1000 * (0.28 + (i % 5) * 0.05) + i * 0.137) % 1;
      var x = fx + Math.sin(i * 12.9) * spread * 0.45 + Math.sin(now / 420 + i) * size * 3;
      var y = bottom - phase * (bottom - top) * 1.15;
      ctx.globalAlpha = Math.max(0, 1 - phase);
      ctx.fillStyle = i % 3 ? "#ffb347" : "#ffe28a";
      ctx.fillRect(Math.round(x / size) * size, Math.round(y / size) * size, size * (1 + (i % 2)), size * (1 + (i % 2)));
    }
    ctx.globalAlpha = 1;
  }

  function drawBackground(now) {
    ctx.fillStyle = "#1c141c";
    ctx.fillRect(0, 0, viewW, viewH);
    var img = art(ART.room);
    if (!img) return;
    var box = roomBox();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, box.x, box.y, box.w, box.h);
    drawEmbers(box, now);
  }

  function reactionMotion(now) {
    if (!reaction || reaction.type !== "slap") return { x: 0, y: 0 };
    var elapsed = (now - reaction.t0) / 1000;
    if (elapsed > 0.45) return { x: 0, y: 0 };
    var decay = 1 - elapsed / 0.45;
    return { x: Math.sin(elapsed * 46) * 8 * decay, y: 0 };
  }

  function isAngry(now) {
    if (!reaction) return false;
    if (reaction.type !== "slap" && reaction.type !== "flip") return false;
    return (now - reaction.t0) / 1000 <= 1.8;
  }


  function drawPawPrint(x, y, size, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#5c2430";
    var u = Math.max(pixel, size / 8);
    var toes = [
      [-2, -2],
      [-1, -3],
      [1, -3],
      [2, -2],
    ];
    var i;
    for (i = 0; i < toes.length; i++) {
      ctx.fillRect(snap(x + toes[i][0] * u), snap(y + toes[i][1] * u), u, u);
    }
    ctx.fillRect(snap(x - u * 2), snap(y), u * 4, u * 2);
    ctx.restore();
  }

  function drawPerson(now, motion, angry) {
    var person = PEOPLE[index];
    var unit = sceneUnit();
    var box = roomBox();
    var cx = viewW / 2 + slideX + motion.x;
    var footY = box.y + box.h * ROOM_HEARTH + motion.y;
    ctx.imageSmoothingEnabled = false;

    var jumper = art(ART.jumpers[index % ART.jumpers.length]);
    var bodyH = unit * 0.34;
    var bodyW = jumper ? (bodyH * jumper.naturalWidth) / jumper.naturalHeight : bodyH * 0.62;
    var bodyTop = footY - bodyH;
    if (jumper) ctx.drawImage(jumper, Math.round(cx - bodyW / 2), Math.round(bodyTop), Math.round(bodyW), Math.round(bodyH));

    var img = art(angry ? person.angry : person.happy);
    if (!img) return null;
    var chin = person.chin || 1;
    var headH = unit * 0.3;
    var faceH = headH / chin;
    var faceW = (faceH * img.naturalWidth) / img.naturalHeight;
    var top = bodyTop + bodyH * 0.06 - headH;
    ctx.drawImage(img, Math.round(cx - faceW / 2), Math.round(top), Math.round(faceW), Math.round(faceH));

    var hat = art(ART.hat);
    if (hat) {
      var hatW = faceW * 0.78;
      var hatH = (hatW * hat.naturalHeight) / hat.naturalWidth;
      ctx.drawImage(hat, Math.round(cx - hatW * 0.44), Math.round(top + headH * 0.3 - hatH), Math.round(hatW), Math.round(hatH));
    }

    var face = { faceX: cx + faceW * 0.2, faceY: top + headH * 0.64 };
    if (pawPrint && pawPrint.index === index) {
      var age = (now - pawPrint.t0) / 1000;
      if (age < 1) {
        var alpha = age > 0.72 ? 0.92 * (1 - (age - 0.72) / 0.28) : 0.92;
        drawPawPrint(face.faceX, face.faceY, unit * 0.045, alpha);
      }
    }
    return face;
  }

  function pawPose(now) {
    var pose = { slap: 0, flip: 0, bob: 0, showBubble: false };
    if (!action) return pose;
    var elapsed = (now - action.t0) / 1000;
    if (action.type === "slap") {
      var p = elapsed / 0.48;
      if (p < 1) {
        pose.slap = p < 0.36 ? Math.sin((p / 0.36) * Math.PI / 2) : Math.cos(((p - 0.36) / 0.64) * Math.PI / 2);
      }
    } else if (action.type === "flip") {
      var f = elapsed / 1.35;
      if (f < 1) {
        var enter = Math.min(1, f / 0.15);
        var leave = f > 0.78 ? Math.max(0, 1 - (f - 0.78) / 0.22) : 1;
        pose.flip = enter * leave;
      }
    } else if (action.type === "miao") {
      var m = elapsed / 0.9;
      if (m < 1) {
        pose.bob = Math.sin(m * Math.PI) * 18;
        pose.showBubble = m < 0.92;
      }
    }
    return pose;
  }

  // Draws a leg sprite with its toes at (x, top) and repeats the lower
  // part of the leg so it always reaches the bottom of the screen.
  function drawLeg(img, x, top, w) {
    var h = (w * img.naturalHeight) / img.naturalWidth;
    var left = Math.round(x - w / 2);
    ctx.drawImage(img, left, Math.round(top), Math.round(w), Math.round(h));
    var srcTop = Math.round(img.naturalHeight * 0.62);
    var srcH = Math.round(img.naturalHeight * 0.34);
    var tileH = (srcH * w) / img.naturalWidth;
    var y = top + (srcTop + srcH) * (w / img.naturalWidth);
    while (y < viewH) {
      ctx.drawImage(img, 0, srcTop, img.naturalWidth, srcH, left, Math.round(y), Math.round(w), Math.ceil(tileH));
      y += tileH;
    }
  }

  function drawPaw(face, pose) {
    var unit = sceneUnit();
    var rest = art(ART.pawRest);
    var flip = art(ART.pawFlip);
    if (!rest) return;
    var w = unit * 0.17;
    var restX = viewW * 0.68;
    var restTop = viewH * 0.58;
    var aimX = face ? face.faceX : viewW * 0.5;
    var aimY = face ? face.faceY : viewH * 0.4;
    var x = restX + (aimX - restX) * pose.slap * 0.72;
    var top = restTop + (aimY - restTop) * pose.slap * 0.55 - pose.bob;
    ctx.imageSmoothingEnabled = false;
    if (pose.flip > 0.35 && flip) {
      var fw = (w * flip.naturalWidth) / rest.naturalWidth;
      var fh = (fw * flip.naturalHeight) / flip.naturalWidth;
      drawLeg(flip, x, top - fh * 0.2, fw);
    } else {
      drawLeg(rest, x, top, w);
    }
    if (pose.showBubble) drawBubble(x - w * 1.6, top - w * 0.5);
  }

  function drawBubble(x, y) {
    ctx.save();
    ctx.font = "700 18px Courier New, monospace";
    var text = "MIAO";
    var width = ctx.measureText(text).width + 20;
    var height = 32;
    ctx.fillStyle = "#fff6df";
    ctx.fillRect(snap(x), snap(y), width, height);
    ctx.strokeStyle = "#1a1014";
    ctx.lineWidth = pixel;
    ctx.strokeRect(snap(x), snap(y), width, height);
    ctx.fillStyle = "#1a1014";
    ctx.fillText(text, snap(x) + 10, snap(y) + 22);
    ctx.restore();
  }

  function drawHud() {
    ctx.fillStyle = "rgba(20, 12, 16, 0.78)";
    ctx.fillRect(8, 8, 236, audioOn ? 56 : 80);
    ctx.fillStyle = "#f6e7b5";
    ctx.font = "700 20px Courier New, monospace";
    ctx.fillText("SECRET SANTA CAT", 18, 32);
    ctx.font = "16px Courier New, monospace";
    ctx.fillStyle = "#ffb15a";
    ctx.fillText(index + 1 + " / " + PEOPLE.length, 18, 54);
    if (!audioOn) {
      ctx.fillStyle = "#f6e7b5";
      ctx.font = "14px Courier New, monospace";
      ctx.fillText("CLICK OR PRESS A KEY", 18, 78);
    }
  }

  function update(now, dt) {
    if (action) {
      var elapsed = (now - action.t0) / 1000;
      var dur = action.type === "slap" ? 0.48 : action.type === "flip" ? 1.35 : 0.9;
      if (!action.fired) {
        if (action.type === "slap" && elapsed >= 0.16) {
          action.fired = true;
          playSlap();
          reaction = { type: "slap", t0: now };
          pawPrint = { t0: now, index: index };
        } else if (action.type === "flip" && elapsed >= 0.08) {
          action.fired = true;
          reaction = { type: "flip", t0: now };
        } else if (action.type === "miao") {
          action.fired = true;
        }
      }
      if (elapsed >= dur) action = null;
    }
    if (reaction) {
      var limit = 1.8;
      if ((now - reaction.t0) / 1000 > limit) reaction = null;
    }
    if (pawPrint && (now - pawPrint.t0) / 1000 > 1) pawPrint = null;
    slideX += (0 - slideX) * Math.min(1, dt * 9);
  }

  function drawMessage(text) {
    resize();
    ctx.fillStyle = "#1c141c";
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.fillStyle = "#f6e7b5";
    ctx.font = "18px Courier New, monospace";
    ctx.fillText(text, 24, 48);
  }

  function draw(now) {
    resize();
    if (!ready) {
      drawMessage(loadError || "LIGHTING THE FIRE...");
      return;
    }
    var motion = reactionMotion(now);
    var pose = pawPose(now);
    var angry = isAngry(now);
    drawBackground(now);
    var face = drawPerson(now, motion, angry);
    drawPaw(face, pose);
    drawHud();
  }

  function frame(now) {
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (ready) update(now, dt);
    draw(now);
    requestAnimationFrame(frame);
  }

  function boot() {
    var sources = [ART.room, ART.hat, ART.pawRest, ART.pawFlip].concat(ART.jumpers);
    PEOPLE.forEach(function (person) {
      sources.push(person.happy, person.angry);
    });
    var pending = sources.length;
    sources.forEach(function (src) {
      var img = new Image();
      img.onload = function () {
        pending--;
        if (pending === 0) ready = true;
      };
      img.onerror = function () {
        loadError = "COULD NOT LOAD " + src;
      };
      img.src = src;
      images[src] = img;
    });
    requestAnimationFrame(frame);
  }

  boot();
})();
