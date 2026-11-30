// Right ascension (hours), declination (degrees) and visual magnitude, J2000.
const catalogue = [
  // Cassiopeia
  [.153,59.150,2.28], [.675,56.537,2.24], [.945,60.717,2.47],
  [1.430,60.235,2.68], [1.906,63.670,3.35],
  // Cepheus
  [21.310,62.585,2.45], [21.478,70.561,3.23], [23.656,77.632,3.21],
  [22.828,66.201,3.52], [22.181,58.201,3.39],
  // Ursa Minor
  [2.530,89.264,1.98], [17.537,86.586,4.35], [16.766,82.037,4.23],
  [15.735,77.794,4.32], [16.292,75.754,4.95], [15.345,71.834,3.00], [14.845,74.156,2.08],
  // Ursa Major
  [11.062,61.751,1.79], [11.031,56.382,2.37], [11.897,53.695,2.44],
  [12.257,57.033,3.31], [12.900,55.960,1.77], [13.399,54.925,2.23], [13.792,49.313,1.86],
  // Perseus: Mirfak, Algol, Epsilon, Gamma, Delta, Rho and Eta.
  [3.405,49.861,1.79], [3.136,40.956,2.09], [3.964,40.010,2.90], [3.080,53.506,2.91],
  [3.715,47.788,3.01], [3.086,38.840,3.32], [2.845,55.895,3.77],
  // Auriga: Capella, Menkalinan, Theta, Iota, Epsilon, Eta and Delta.
  [5.278,45.999,.08], [5.992,44.947,1.90], [5.995,37.213,2.62], [4.950,33.166,2.69],
  [5.033,43.823,3.03], [5.109,41.235,3.18], [5.992,54.285,3.72],
];

const rad = Math.PI / 180;
const tilt = 41 * rad;

// Decorative stars fill out the sky around the projected catalogue.
function backgroundStars(width, height) {
  const count = Math.min(320, Math.max(150, Math.round(width * height / 1250)));
  let seed = 16491;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({length: count}, () => ({
    x: next() * width,
    y: (.02 + next() * .70) * height,
    magnitude: 5.3 + next() * 2.7,
  }));
}

export function projectStars(date, width, height, {lat = 39.279, lon = -.383} = {}) {
  const days = (date.valueOf() - Date.UTC(2000, 0, 1, 12)) / 86400000;
  const sidereal = ((280.46061837 + 360.98564736629 * days + lon) % 360) * rad;
  const latitude = lat * rad;
  const sinLat = Math.sin(latitude), cosLat = Math.cos(latitude);
  const sinTilt = Math.sin(tilt), cosTilt = Math.cos(tilt);
  const scale = Math.min(height * 1.10, width * .93);
  const center = width * (width > height * 1.55 ? .64 : .57);
  const points = backgroundStars(width, height);

  for (const [ra, dec, magnitude] of catalogue) {
    const hourAngle = sidereal - ra * 15 * rad;
    const declination = dec * rad;
    const cosDec = Math.cos(declination), sinDec = Math.sin(declination);
    const north = sinDec * cosLat - cosDec * Math.cos(hourAngle) * sinLat;
    const east = -cosDec * Math.sin(hourAngle);
    const up = sinDec * sinLat + cosDec * Math.cos(hourAngle) * cosLat;
    if (up <= .035) continue;
    const forward = north * cosTilt + up * sinTilt;
    if (forward <= 0) continue;
    const vertical = up * cosTilt - north * sinTilt;
    const x = center + scale * east / (1 + forward);
    const y = height * .45 - scale * vertical / (1 + forward);
    if (x >= 0 && x <= width && y >= 0 && y <= height * .81) {
      points.push({ x, y, magnitude });
    }
  }
  return points;
}

export function paintStarField(ctx, points, seconds) {
  for (const { x, y, magnitude } of points) {
    if (magnitude >= 5.3) {
      const brightness = (8 - magnitude) / 2.7;
      const shimmer = seconds === null ? 1 : .79 + .21 * Math.sin(seconds * 1.05 + x * .25 + y * .11);
      const radius = .53 + brightness * .53;
      ctx.fillStyle = "rgba(224, 238, 255, " + ((.30 + .55 * brightness) * shimmer) + ")";
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    const brightness = Math.min(1, Math.max(.30, 1 - (magnitude - 1.7) * .17));
    const wave = seconds === null ? 1 : .5 + .5 * Math.sin(seconds * (1.2 + magnitude * .19) + x * .14 + y * .31);
    const twinkle = .07 + .93 * wave ** 1.75;
    const radius = .62 + brightness * 1.17;
    ctx.fillStyle = "rgba(203, 222, 243, " + (brightness * .30 * twinkle) + ")";
    ctx.beginPath();
    ctx.arc(x, y, radius * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(245, 246, 235, " + (brightness * twinkle) + ")";
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

const meteors = [
  { at: 1.38, duration: .92, x: .29, y: .15, dx: .28, dy: .19 },
  { at: 8.7, duration: .75, x: .79, y: .19, dx: -.20, dy: .14 },
  { at: 17.2, duration: 1.02, x: .52, y: .10, dx: .29, dy: .24 },
];

export function paintMeteors(ctx, width, height, seconds) {
  const now = seconds % 25;
  for (const meteor of meteors) {
    const progress = (now - meteor.at) / meteor.duration;
    if (progress < 0 || progress >= 1) continue;
    const tail = Math.max(0, progress - .38);
    const x = (meteor.x + meteor.dx * progress) * width;
    const y = (meteor.y + meteor.dy * progress) * height;
    const tailX = (meteor.x + meteor.dx * tail) * width;
    const tailY = (meteor.y + meteor.dy * tail) * height;
    if (tailX === x && tailY === y) continue;
    const strength = Math.sin(Math.PI * progress) ** .75;
    const gradient = ctx.createLinearGradient(tailX, tailY, x, y);
    gradient.addColorStop(0, "rgba(161, 197, 233, 0)");
    gradient.addColorStop(.73, "rgba(187, 221, 255, " + (strength * .44) + ")");
    gradient.addColorStop(1, "rgba(239, 248, 255, " + strength + ")");
    ctx.save();
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 1.25;
    ctx.shadowColor = "#a1cbf4";
    ctx.shadowBlur = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.restore();
  }
}
