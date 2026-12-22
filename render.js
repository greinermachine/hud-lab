// Source camera: OS04C10 narrow road, 1344 × 760. The video uses a 960 × 540 crop.
const crop = { x: 192, y: 0, width: 960, height: 540 };
const focal = 1522 * 0.75;

function projector([roll, pitch, yaw, height]) {
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);

  // openpilot uses forward, right, down. Lower the trajectory to the road,
  // rotate into the device frame (Rz Ry Rx), then project into this crop.
  return ([x, y, z], offset) => {
    const right = y + offset;
    const down = z + height;
    const ry = cr * right - sr * down;
    const rz = sr * right + cr * down;
    const px = cp * x + sp * rz;
    const pz = cp * rz - sp * x;
    const scale = focal / (cy * px - sy * ry);
    return [672 - crop.x + scale * (sy * px + cy * ry), 380 - crop.y + scale * pz];
  };
}

function visiblePath(frame) {
  // Stop short of a reported lead vehicle and never extrapolate the model.
  const far = Math.min(45, frame.lead == null ? Infinity : frame.lead - 1.2);
  const near = 5.25;
  const points = [];
  for (let i = 1; i < frame.xyz.length; i++) {
    const a = frame.xyz[i - 1], b = frame.xyz[i];
    if (a[0] >= far) break;
    if (b[0] < near || b[0] <= a[0]) continue;
    const at = x => a.map((v, j) => v + (b[j] - v) * (x - a[0]) / (b[0] - a[0]));
    if (!points.length) points.push(at(near));
    points.push(b[0] > far ? at(far) : b);
    if (b[0] >= far) break;
  }
  return points;
}

function curve(points, path = new Path2D(), join = false) {
  if (join) path.lineTo(...points[0]);
  else path.moveTo(...points[0]);
  // Join the projected samples smoothly while passing through every sample.
  for (let i = 1; i < points.length; i++) {
    const a = points[i-1], b = points[i];
    const prev = points[i-2] || a, next = points[i+1] || b;
    path.bezierCurveTo(a[0]+(b[0]-prev[0])/6, a[1]+(b[1]-prev[1])/6,
                       b[0]-(next[0]-a[0])/6, b[1]-(next[1]-a[1])/6, ...b);
  }
  return path;
}

function paintPath(ctx, frame) {
  const points = visiblePath(frame);
  if (points.length < 2) return;
  const project = projector(frame.cal);
  const halfWidth = 0.72;
  const left = points.map(p => project(p, -halfWidth));
  const right = points.map(p => project(p, halfWidth)).reverse();

  ctx.save();
  const edges = curve(left);
  const band = curve(right, new Path2D(edges), true);
  band.closePath();
  edges.addPath(curve(right));
  ctx.fillStyle = design.accent;
  ctx.globalAlpha = 0.35;
  ctx.fill(band);
  ctx.globalAlpha = 1;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.25;
  ctx.strokeStyle = design.accent;
  ctx.shadowColor = design.accent;
  ctx.shadowBlur = 8;
  ctx.stroke(edges);
  ctx.shadowBlur = 0;

  // Feather the far end and fade out just above this car's hood.
  const end = project(points.at(-1), 0);
  const fadeX = points[0][0] + 0.6 * (points.at(-1)[0] - points[0][0]);
  const index = points.findIndex(p => p[0] >= fadeX);
  const a = points[index - 1], b = points[index];
  const fraction = (fadeX - a[0]) / (b[0] - a[0]);
  const fade = project(a.map((v, j) => v + fraction * (b[j] - v)), 0);
  // For a shallow bend, keep the mask horizontal across the width of the band.
  const dx = fade[0] - end[0];
  const dy = Math.max(12, fade[1] - end[1]);
  const weight = Math.min(1, Math.abs(dx) / (2 * dy));
  ctx.globalCompositeOperation = 'destination-in';
  const farMask = ctx.createLinearGradient(...end, end[0] + dx * weight, end[1] + dy);
  farMask.addColorStop(0, 'transparent');
  farMask.addColorStop(1, 'black');
  ctx.fillStyle = farMask;
  ctx.fillRect(0, 0, crop.width, crop.height);
  const hoodMask = ctx.createLinearGradient(0, 325, 0, 443);
  hoodMask.addColorStop(0, 'black');
  hoodMask.addColorStop(1, 'transparent');
  ctx.fillStyle = hoodMask;
  ctx.fillRect(0, 0, crop.width, crop.height);
  ctx.restore();
}
