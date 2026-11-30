const drops = Array.from({ length: 265 }, () => ({
  x: -.06 + Math.random() * 1.2,
  phase: Math.random(),
  speed: .76 + Math.random() * .67,
  length: 12 + Math.random() * 34,
  depth: Math.random(),
  spread: Math.random(),
  tilt: .62 + Math.random() * .75,
  impact: Math.random() > .55,
  spray: Array.from({ length: 5 }, () => ({
    dx: (Math.random() - .5) * 2,
    dy: .42 + Math.random() * .58,
    size: .45 + Math.random() * .85,
  })),
}));

const beads = Array.from({ length: 19 }, (_, index) => ({
  x: index === 0 ? .78 : .04 + Math.random() * .92,
  y: index === 0 ? .36 : .05 + Math.random() * .74,
  phase: index === 0 ? .38 : Math.random(),
  duration: 4.5 + Math.random() * 5,
  size: index === 0 ? 6.8 : 1.2 + Math.random() ** 1.7 * 5.4,
  slide: index % 5 === 0,
  tilt: Math.random() * .8 - .4,
  shape: Math.random() * .6 + .25,
}));

export function paintRain(ctx, width, height, seconds, density, storm, photo) {
  if (!width || !height) return;
  const fallRate = storm ? .9 : .75;
  const count = Math.min(drops.length, density, Math.round(density * (.63 + width / 1850)));
  const gust = 1 + .09 * Math.sin(seconds * .84);
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const drop = drops[i];
    const duration = (.74 + drop.depth * .27) / (drop.speed * fallRate);
    const splashTime = drop.impact ? .22 + drop.spread * .13 : 0;
    const cycle = duration + splashTime;
    const elapsed = (seconds + drop.phase * cycle) % cycle;
    const end = height * (.825 + drop.depth * .162);
    const lean = (storm ? .30 : .18) * drop.tilt * gust;
    const xAtGround = drop.x * width;
    if (elapsed >= duration) {
      paintSplash(ctx, xAtGround, end, drop, (elapsed - duration) / splashTime);
      continue;
    }
    const progress = (elapsed / duration) ** 1.27;
    const x = xAtGround + (1 - progress) * end * lean;
    const y = -13 + (end + 13) * progress;
    const length = drop.length * (storm ? 1.18 : 1) * (.54 + drop.depth * .55) * (.68 + progress * .32);
    const tailX = x + length * lean;
    const tailY = y - length;
    const alpha = (.24 + drop.depth * .64) * (.73 + drop.spread * .27);
    if ((x < -4 && tailX < -4) || x > width + 4 || y < 0) continue;
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(x, y);
    if (drop.depth > .57) {
      const streak = ctx.createLinearGradient(tailX, tailY, x, y);
      streak.addColorStop(0, "rgba(183, 214, 233, 0)");
      streak.addColorStop(.48, "rgba(202, 227, 241, " + alpha * .48 + ")");
      streak.addColorStop(.87, "rgba(232, 246, 252, " + alpha + ")");
      streak.addColorStop(1, "rgba(213, 236, 247, " + alpha * .42 + ")");
      ctx.strokeStyle = streak;
    } else {
      ctx.strokeStyle = "rgba(210, 231, 244, " + alpha * .73 + ")";
    }
    ctx.lineWidth = .48 + drop.depth * 1.14;
    ctx.stroke();
  }
  paintGlass(ctx, width, height, seconds, storm, photo);
  ctx.restore();
}

function paintSplash(ctx, x, y, drop, progress) {
  const fade = 1 - progress;
  const radius = (.9 + 12 * progress) * (.55 + drop.depth * .65);
  ctx.lineWidth = .55 + drop.depth * .47;
  ctx.strokeStyle = "rgba(199, 224, 236, " + (fade * .46) + ")";
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * .21, 0, 0, Math.PI * 2);
  ctx.stroke();

  for (const spray of drop.spray) {
    const dx = spray.dx * progress * (9 + 10 * drop.depth);
    const arc = 4 * progress * fade * spray.dy * (4 + 11 * drop.depth);
    const size = spray.size * (.55 + drop.depth * .48);
    ctx.strokeStyle = "rgba(224, 242, 246, " + fade * (.48 + drop.depth * .41) + ")";
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(x + dx, y - arc);
    ctx.lineTo(x + dx * .86, y - arc + size * (1.55 - progress));
    ctx.stroke();
  }
}

function glassDrift(slip, index, height) {
  return Math.sin(slip * 4.5 + index) * slip * height * .012;
}

function paintGlass(ctx, width, height, seconds, storm, photo) {
  const count = storm ? beads.length : 14;
  const tileWidth = photo.naturalWidth / 2;
  const tileHeight = photo.naturalHeight / 3;
  // Same centered cover as the CSS weather layer. Choose the rain or storm tile.
  const viewWidth = Math.max(width, height * 2.25);
  const viewHeight = Math.max(height, width / 2.25);
  const tileX = storm ? 0 : tileWidth;
  const tileY = storm ? tileHeight * 2 : tileHeight;
  const scaleX = tileWidth / viewWidth;
  const scaleY = tileHeight / viewHeight;

  for (let i = 0; i < count; i++) {
    const bead = beads[i];
    const life = (seconds / bead.duration + bead.phase) % 1;
    const fade = Math.min(life * 28, 1, (1 - life) * 7);
    const slip = bead.slide ? Math.max(0, (life - .32) / .68) : 0;
    const travel = slip ** 2 * height * .125;
    const wobble = glassDrift(slip, i, height);
    const x = bead.x * width + wobble;
    const y = bead.y * height + travel;
    const size = bead.size * (1 + .19 * Math.max(0, 1 - life * 15));
    const top = size * (1 + travel * .021);
    const bottom = size * (1 - slip * .12);

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = fade;
    if (travel > size) {
      const streak = ctx.createLinearGradient(0, -travel, 0, 0);
      streak.addColorStop(0, "rgba(210, 230, 237, 0)");
      streak.addColorStop(.60, "rgba(165, 196, 212, .16)");
      streak.addColorStop(1, "rgba(223, 240, 247, .36)");
      ctx.strokeStyle = streak;
      ctx.lineWidth = Math.max(.5, size * .2);
      ctx.beginPath();
      ctx.moveTo(-wobble, -travel);
      for (let step = 1; step <= 10; step++) {
        const point = slip * step / 10;
        ctx.lineTo(glassDrift(point, i, height) - wobble, point ** 2 * height * .125 - travel);
      }
      ctx.stroke();
    }
    ctx.rotate(bead.tilt * .64);

    // The droplet stretches upward as it runs, with most water at its leading edge.
    ctx.beginPath();
    ctx.moveTo(-size * .19, -top * .89);
    ctx.bezierCurveTo(size * .27, -top, size * bead.shape, -top * .37, size * .78, -bottom * .06);
    ctx.bezierCurveTo(size * 1.04, bottom * .48, size * .48, bottom * .94, -size * .16, bottom * .91);
    ctx.bezierCurveTo(-size * .68, bottom * .86, -size * .95, bottom * .38, -size * .79, -top * .11);
    ctx.bezierCurveTo(-size * .62, -top * .52, -size * .53, -top * .81, -size * .19, -top * .89);
    ctx.closePath();
    ctx.save();
    ctx.clip();
    if (tileWidth && width && height) {
      const sampleW = Math.min(tileWidth, Math.max(1, size * scaleX * 1.55));
      const sampleH = Math.min(tileHeight, Math.max(1, (top + bottom) * scaleY * .68));
      const sourceX = Math.min(tileX + tileWidth - sampleW, Math.max(tileX, tileX + (x + (viewWidth - width) / 2 + size * 1.2) * scaleX - sampleW / 2));
      const sourceY = Math.min(tileY + tileHeight - sampleH, Math.max(tileY, tileY + (y + (viewHeight - height) / 2 - size * 1.9) * scaleY - sampleH / 2));
      ctx.globalAlpha = fade * .74;
      ctx.drawImage(photo, sourceX, sourceY, sampleW, sampleH, -size, -top, size * 2, top + bottom);
    }
    ctx.globalAlpha = fade;
    const rim = ctx.createLinearGradient(-size * .61, -top, size * .48, bottom);
    rim.addColorStop(0, "rgba(9, 22, 29, .38)");
    rim.addColorStop(.26, "rgba(14, 29, 34, .13)");
    rim.addColorStop(.62, "rgba(211, 237, 249, 0)");
    rim.addColorStop(.9, "rgba(189, 219, 235, .18)");
    rim.addColorStop(1, "rgba(218, 241, 250, .41)");
    ctx.fillStyle = rim;
    ctx.fillRect(-size, -top, size * 2, top + bottom);
    ctx.restore();

    const glint = ctx.createLinearGradient(-size * .54, 0, size * .36, 0);
    glint.addColorStop(0, "rgba(233, 245, 250, 0)");
    glint.addColorStop(.44, "rgba(239, 251, 255, .78)");
    glint.addColorStop(1, "rgba(233, 245, 250, 0)");
    ctx.strokeStyle = glint;
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(.44, size * .10);
    ctx.beginPath();
    ctx.moveTo(-size * .54, bottom * .51);
    ctx.quadraticCurveTo(-size * .23, bottom * .87, size * .36, bottom * .64);
    ctx.stroke();
    ctx.restore();
  }
}

function lightningGenerator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function splitLightning(from, to, depth, wobble, random) {
  if (!depth) return [from, to];
  const middle = [
    (from[0] + to[0]) / 2 + (random() - .5) * wobble,
    (from[1] + to[1]) / 2 + (random() - .5) * wobble * .28,
  ];
  return splitLightning(from, middle, depth - 1, wobble * .55, random).slice(0, -1)
    .concat(splitLightning(middle, to, depth - 1, wobble * .55, random));
}

function makeStrike(seed) {
  const random = lightningGenerator(seed);
  const main = splitLightning([0, .16], [random() * .24 - .30, .78], 7, .37, random);
  const paths = [{ points: main, weight: 1 }];
  for (const [index, side] of [[27, -1], [43, 1], [64, -1], [83, 1], [104, -1]]) {
    const from = main[index];
    const to = [from[0] + side * (.10 + random() * .21), from[1] + .10 + random() * .20];
    const fork = splitLightning(from, to, 5, .18, random);
    const weight = .25 + random() * .25;
    paths.push({ points: fork, weight });
    const twig = fork[12];
    paths.push({
      points: splitLightning(twig, [twig[0] + side * .12, twig[1] + .10], 4, .09, random),
      weight: weight * .47,
    });
  }
  return paths;
}

const lightningStrikes = [12032, 9415, 57291, 203168].map(makeStrike);

export function paintLightning(ctx, width, height, seconds) {
  const timing = seconds + 6.9;
  const age = timing % 8;
  if (age >= .74 || !width || !height) return;
  const rise = Math.min(1, age / .042);
  const intensity = rise * Math.exp(-3.9 * Math.max(0, age - .06)) * Math.min(1, (.74 - age) * 15);
  const cloudLight = rise * Math.exp(-4.7 * age) * Math.min(1, (.74 - age) * 9);
  const strike = Math.floor(timing / 8) % lightningStrikes.length;
  const direction = strike % 2 ? -1 : 1;
  const x = width * (.72 - strike * .042);
  const unit = Math.min(width * .93, height * 1.22) * direction;

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  if (age < .28) {
    // Wash light over the upper sky only at the onset of the same strike.
    const flash = Math.min(1, age / .026) * (1 - age / .28) ** 2;
    const wash = ctx.createLinearGradient(0, 0, 0, height * .85);
    wash.addColorStop(0, "rgba(229, 238, 255, " + (flash * .42) + ")");
    wash.addColorStop(.43, "rgba(210, 227, 251, " + (flash * .26) + ")");
    wash.addColorStop(1, "rgba(210, 227, 251, 0)");
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height * .85);
  }

  ctx.save();
  ctx.translate(x - unit * .09, height * .24);
  ctx.scale(Math.max(1, width / height * .67), .79);
  const radius = height * .48;
  const glow = ctx.createRadialGradient(radius * .17, -radius * .11, 0, 0, 0, radius);
  glow.addColorStop(0, "rgba(215, 226, 248, " + (cloudLight * .72) + ")");
  glow.addColorStop(.26, "rgba(170, 199, 245, " + (cloudLight * .46) + ")");
  glow.addColorStop(.66, "rgba(136, 163, 233, " + (cloudLight * .12) + ")");
  glow.addColorStop(1, "rgba(136, 163, 233, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  ctx.restore();

  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const paths = lightningStrikes[strike];
  for (const { points, weight } of paths) {
    const [first, ...rest] = points;
    const last = points.at(-1);
    const taper = ctx.createLinearGradient(x + first[0] * unit, first[1] * height, x + last[0] * unit, last[1] * height);
    taper.addColorStop(0, "rgba(247, 251, 255, " + (weight === 1 ? .3 : .91) + ")");
    taper.addColorStop(.18, "#f8fcff");
    taper.addColorStop(.69, "rgba(230, 240, 255, .88)");
    taper.addColorStop(1, "rgba(207, 226, 255, " + (weight === 1 ? .45 : .05) + ")");
    ctx.beginPath();
    ctx.moveTo(x + first[0] * unit, first[1] * height);
    for (const [dx, y] of rest) ctx.lineTo(x + dx * unit, y * height);

    ctx.globalAlpha = intensity * weight * .78;
    ctx.shadowColor = "#a1b9e9";
    ctx.shadowBlur = 16 * weight;
    ctx.strokeStyle = "#99b3ec";
    ctx.lineWidth = .35 + weight * 4.2;
    ctx.stroke();

    ctx.globalAlpha = Math.min(1, intensity * 1.5) * (.54 + weight * .46);
    ctx.shadowBlur = 4 * weight;
    ctx.strokeStyle = taper;
    ctx.lineWidth = .29 + weight * 1.53;
    ctx.stroke();
  }
  ctx.restore();
}
