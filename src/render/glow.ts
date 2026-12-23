/** Stroke the current path as a neon line: two soft additive passes under a bright core. */
export function glowStroke(
  ctx: CanvasRenderingContext2D,
  colour: string,
  width: number,
  strength = 1,
  cap: CanvasLineCap = 'round',
): void {
  ctx.save();
  ctx.lineCap = cap;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = colour;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.1 * strength;
  ctx.lineWidth = width * 5;
  ctx.stroke();
  ctx.globalAlpha = 0.26 * strength;
  ctx.lineWidth = width * 2.4;
  ctx.stroke();
  ctx.globalAlpha = strength;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

/** Fill the current path with a soft additive halo. */
export function glowFill(ctx: CanvasRenderingContext2D, colour: string, strength = 1): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.3 * strength;
  ctx.shadowColor = colour;
  ctx.shadowBlur = 16;
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.restore();
}
