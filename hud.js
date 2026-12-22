// Try changing these settings, save the file, then refresh index.html.
// Measurements in the replay use meters, seconds and mph.
const design = {
  accent: '#75ffda',
  dotRadius: 3.4,
  sidewaysScale: 4.6,  // Pixels per meter. Larger values exaggerate turns.
  forwardScale: 0.87,
};

// This preview is a diagram. It has no dependency on driver position.
// A forecast has one [forward, right, down] point every quarter second.
function drawPreview(ctx, frame, reflection) {
  ctx.save();
  const scale = reflection ? 2.25 : Math.min(1.65, Math.max(1, 720 / ctx.canvas.clientWidth));
  ctx.translate(480, reflection ? 270 : 514 - 58 * scale);
  ctx.scale(scale, reflection ? -scale : scale);

  if (!reflection) {
    ctx.fillStyle = 'rgba(4, 15, 19, .80)';
    ctx.beginPath();
    ctx.roundRect(-176, -58, 352, 116, 26);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.20)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // The reference line shows straight ahead. Forward and lateral scales
  // stay constant so the path shrinks as predicted speed falls.
  ctx.beginPath();
  ctx.moveTo(0, 33);
  ctx.lineTo(0, -45);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#81949b';
  ctx.setLineDash([3, 5]);
  ctx.stroke();
  ctx.setLineDash([]);
  const trail = frame.forecast.map(([forward, right]) =>
    [right * design.sidewaysScale, 33 - forward * design.forwardScale]
  );
  ctx.strokeStyle = design.accent;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke(curve(trail));
  ctx.fillStyle = design.accent;
  for (let i = 2; i < trail.length; i += 2) {
    ctx.beginPath();
    ctx.arc(...trail[i], design.dotRadius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, 27);
  ctx.lineTo(7, 43);
  ctx.lineTo(0, 40);
  ctx.lineTo(-7, 43);
  ctx.closePath();
  ctx.fill();

  // Left value is measured. Right value is the model's prediction at +3s.
  ctx.textAlign = 'center';
  for (const [x, speed, label, color] of [
    [-111, frame.mph, 'MPH NOW', '#ffffff'],
    [111, frame.futureMph, 'MPH IN 3 S', design.accent],
  ]) {
    ctx.fillStyle = color;
    ctx.font = '500 43px "Segoe UI", sans-serif';
    ctx.fillText(Math.round(speed), x, 8);
    ctx.font = '600 12px "Segoe UI", sans-serif';
    ctx.fillText(label, x, 31);
  }
  ctx.restore();
}

// Lateral miss at a road point, measured from the calibrated viewpoint.
// The fixed camera image lets us isolate this one parallax effect.
function drift(forward, headCm, imageDistance) {
  return (headCm / 100) * (1 - forward / imageDistance);
}

function drawExperiment(ctx, frame, mode, headCm, imageDistance, reflection) {
  ctx.clearRect(0, 0, crop.width, crop.height);
  if (reflection) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, crop.width, crop.height);
  }
  if (mode === 'preview' || reflection) {
    drawPreview(ctx, frame, reflection);
    return;
  }
  const move = ([x, y, z]) => [x, y + drift(x, headCm, imageDistance), z];
  const project = projector(frame.cal);
  const points = visiblePath(frame);
  if (points.length < 2) return;

  if (mode === 'ribbon') {
    paintPath(ctx, {...frame, xyz: frame.xyz.map(move)});
  } else {
    // One dot for each half second that fits between the hood and the lead.
    ctx.save();
    for (let i = 2; i < frame.forecast.length; i += 2) {
      const point = frame.forecast[i];
      if (point[0] < points[0][0] || point[0] > points.at(-1)[0]) continue;
      const [x,y] = project(move(point), 0);
      if (y >= 435) continue;
      ctx.beginPath();
      ctx.arc(x,y,Math.max(4, 92 / point[0]),0, Math.PI * 2);
      ctx.fillStyle = design.accent;
      ctx.shadowColor = '#062820';
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.strokeStyle = '#eafff8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Show the original centerline as a reference when the head moves.
  if (headCm !== 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, crop.width, 435);
    ctx.clip();
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.shadowColor = '#102022';
    ctx.shadowBlur = 4;
    ctx.stroke(curve(points.map(point => project(point, 0))));
    ctx.restore();
  }
}
