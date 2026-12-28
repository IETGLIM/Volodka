import type { TerminalAnomalyCopy, TerminalAnomalyEvent } from './terminalAnomalyCopy';

export type PrologueSurveillanceEvent = Extract<TerminalAnomalyEvent, 'dream_entry' | 'dream_glitch'>;

export function isPrologueSurveillanceFeedEvent(
  event: TerminalAnomalyEvent,
): event is PrologueSurveillanceEvent {
  return event === 'dream_entry' || event === 'dream_glitch';
}

const SURVEILLANCE_FEED_TOP = 48;
const SURVEILLANCE_FEED_BOTTOM = 194;
const SURVEILLANCE_SCAN_PERIOD_SECONDS = 3.2;

/** Stable scan position for a given film clock; deterministic and easy to test. */
export function getSurveillanceScanlineY(phaseSeconds: number): number {
  const phase = ((phaseSeconds % SURVEILLANCE_SCAN_PERIOD_SECONDS) + SURVEILLANCE_SCAN_PERIOD_SECONDS)
    % SURVEILLANCE_SCAN_PERIOD_SECONDS;
  return SURVEILLANCE_FEED_TOP
    + (phase / SURVEILLANCE_SCAN_PERIOD_SECONDS) * (SURVEILLANCE_FEED_BOTTOM - SURVEILLANCE_FEED_TOP);
}

/** Slightly irregular record-light pulse, distinct from the scanline movement. */
export function getSurveillanceRecordLightOpacity(phaseSeconds: number): number {
  return 0.55 + 0.35 * ((Math.sin(phaseSeconds * 5.4) + 1) / 2);
}

function drawSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseline: number,
  scale: number,
  alpha: number,
  color: string,
  standing = false,
): void {
  ctx.save();
  ctx.translate(x, baseline);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;

  ctx.beginPath();
  ctx.ellipse(0, standing ? -67 : -50, 9, 12, -0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  if (standing) {
    ctx.moveTo(-10, -53);
    ctx.quadraticCurveTo(-17, -34, -13, -10);
    ctx.lineTo(-15, 0);
    ctx.lineTo(13, 0);
    ctx.lineTo(10, -12);
    ctx.quadraticCurveTo(16, -35, 10, -53);
  } else {
    ctx.moveTo(-9, -41);
    ctx.quadraticCurveTo(-19, -31, -15, -12);
    ctx.lineTo(-8, -4);
    ctx.lineTo(21, -4);
    ctx.lineTo(15, -17);
    ctx.quadraticCurveTo(13, -34, 8, -41);
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = color;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (standing) {
    ctx.moveTo(-7, -7);
    ctx.lineTo(-10, 0);
    ctx.moveTo(7, -7);
    ctx.lineTo(10, 0);
    ctx.moveTo(8, -42);
    ctx.lineTo(18, -23);
  } else {
    ctx.moveTo(-7, -7);
    ctx.lineTo(-16, 8);
    ctx.lineTo(-30, 8);
    ctx.moveTo(7, -7);
    ctx.lineTo(18, 8);
    ctx.lineTo(30, 8);
    ctx.moveTo(8, -35);
    ctx.lineTo(28, -22);
    ctx.lineTo(40, -22);
  }
  ctx.stroke();
  ctx.restore();
}

/** Draws the room's impossible future as a diegetic CCTV frame on the monitor. */
export function drawPrologueSurveillanceFeed(
  ctx: CanvasRenderingContext2D,
  event: PrologueSurveillanceEvent,
  copy: TerminalAnomalyCopy,
  phaseSeconds = 0,
): void {
  const glitch = event === 'dream_glitch';
  const width = 512;
  const height = 288;

  ctx.fillStyle = '#01070b';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = copy.ink;
  ctx.font = 'bold 16px monospace';
  ctx.fillText(copy.header, 20, 29);
  ctx.textAlign = 'right';
  ctx.font = '10px monospace';
  ctx.fillStyle = 'rgba(159, 222, 209, 0.82)';
  ctx.fillText('CAM-02', 490, 28);
  ctx.textAlign = 'left';
  ctx.fillStyle = glitch ? 'rgba(255, 104, 173, 0.9)' : 'rgba(117, 244, 191, 0.92)';
  ctx.globalAlpha = getSurveillanceRecordLightOpacity(phaseSeconds);
  ctx.beginPath();
  ctx.arc(454, 24, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = copy.ink;
  ctx.font = 'bold 9px monospace';
  ctx.fillText('REC', 462, 28);

  const feedX = 16;
  const feedY = 43;
  const feedW = 480;
  const feedH = 157;
  const wall = ctx.createLinearGradient(feedX, feedY, feedX, feedY + feedH);
  wall.addColorStop(0, '#0c2527');
  wall.addColorStop(0.58, '#07191d');
  wall.addColorStop(1, '#02090e');
  ctx.fillStyle = wall;
  ctx.fillRect(feedX, feedY, feedW, feedH);

  // A small, recognizable bedroom/workstation seen from a fixed ceiling camera.
  ctx.fillStyle = 'rgba(103, 176, 159, 0.09)';
  ctx.beginPath();
  ctx.moveTo(feedX, feedY + 2);
  ctx.lineTo(feedX + 84, feedY + 23);
  ctx.lineTo(feedX + 84, feedY + 112);
  ctx.lineTo(feedX, feedY + 139);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(117, 207, 183, 0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(42, 59, 420, 89);

  // Window and radiator on the back wall.
  const windowGlow = ctx.createLinearGradient(330, 61, 442, 122);
  windowGlow.addColorStop(0, 'rgba(123, 198, 187, 0.22)');
  windowGlow.addColorStop(1, 'rgba(24, 58, 65, 0.12)');
  ctx.fillStyle = windowGlow;
  ctx.fillRect(330, 59, 112, 59);
  ctx.strokeStyle = 'rgba(160, 225, 209, 0.55)';
  ctx.strokeRect(330, 59, 112, 59);
  ctx.beginPath();
  ctx.moveTo(386, 59);
  ctx.lineTo(386, 118);
  ctx.moveTo(330, 88);
  ctx.lineTo(442, 88);
  ctx.stroke();

  // Door seam: the standing figure is caught just inside the room.
  ctx.fillStyle = 'rgba(1, 5, 8, 0.7)';
  ctx.fillRect(275, 62, 42, 86);
  ctx.strokeStyle = 'rgba(130, 208, 190, 0.35)';
  ctx.strokeRect(275, 62, 42, 86);
  ctx.fillStyle = 'rgba(190, 226, 204, 0.5)';
  ctx.fillRect(307, 104, 2, 3);

  // Floor perspective and the light falling away from the desk.
  const floor = ctx.createLinearGradient(0, 144, 0, 200);
  floor.addColorStop(0, 'rgba(11, 33, 34, 0.72)');
  floor.addColorStop(1, 'rgba(1, 6, 10, 0.96)');
  ctx.fillStyle = floor;
  ctx.beginPath();
  ctx.moveTo(17, 146);
  ctx.lineTo(495, 146);
  ctx.lineTo(495, 199);
  ctx.lineTo(17, 199);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(112, 194, 173, 0.12)';
  for (let i = 0; i < 6; i += 1) {
    const y = 151 + i * 9;
    ctx.beginPath();
    ctx.moveTo(18, y);
    ctx.lineTo(494, y);
    ctx.stroke();
  }

  // Desk, monitor glow, keyboard and chair anchor the camera image in a real room.
  ctx.fillStyle = '#071115';
  ctx.fillRect(62, 126, 202, 11);
  ctx.fillRect(70, 137, 7, 26);
  ctx.fillRect(246, 137, 7, 26);
  const monitorGlow = ctx.createRadialGradient(151, 105, 3, 151, 105, 62);
  monitorGlow.addColorStop(0, 'rgba(108, 236, 206, 0.22)');
  monitorGlow.addColorStop(1, 'rgba(108, 236, 206, 0)');
  ctx.fillStyle = monitorGlow;
  ctx.fillRect(89, 64, 130, 80);
  ctx.fillStyle = '#071014';
  ctx.fillRect(108, 78, 64, 43);
  ctx.fillStyle = 'rgba(114, 226, 199, 0.48)';
  ctx.fillRect(112, 82, 56, 35);
  ctx.fillStyle = 'rgba(202, 241, 220, 0.56)';
  ctx.fillRect(118, 89, 28, 2);
  ctx.fillRect(118, 95, 43, 2);
  ctx.fillRect(118, 101, 34, 2);
  ctx.fillStyle = '#02080b';
  ctx.fillRect(137, 121, 7, 6);

  ctx.fillStyle = 'rgba(3, 9, 12, 0.9)';
  ctx.beginPath();
  ctx.ellipse(208, 151, 29, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(103, 190, 168, 0.28)';
  ctx.stroke();

  // The seated original stays at the desk; the second body occupies the doorway.
  drawSilhouette(ctx, 207, 151, 0.78, 0.9, '#061014', false);
  drawSilhouette(ctx, 296, 151, 0.95, 0.48, '#9de8d1', true);

  // The future figure has a slight magenta edge, but the base image remains CCTV green.
  ctx.strokeStyle = glitch ? 'rgba(239, 117, 196, 0.9)' : 'rgba(140, 224, 206, 0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(282, 64, 29, 85);

  // Fixed camera diagnostics, reticle and scan lines.
  ctx.strokeStyle = 'rgba(135, 231, 207, 0.3)';
  ctx.beginPath();
  ctx.moveTo(247, 118);
  ctx.lineTo(265, 118);
  ctx.moveTo(256, 109);
  ctx.lineTo(256, 127);
  ctx.stroke();
  for (let y = 45; y < 200; y += 4) {
    ctx.fillStyle = 'rgba(117, 219, 194, 0.055)';
    ctx.fillRect(17, y, 478, 1);
  }

  // A slow rolling scan bar and its soft phosphor tail make the feed feel live.
  const scanY = getSurveillanceScanlineY(phaseSeconds);
  const scanGradient = ctx.createLinearGradient(0, scanY - 5, 0, scanY + 5);
  scanGradient.addColorStop(0, 'rgba(104, 234, 199, 0)');
  scanGradient.addColorStop(0.5, glitch ? 'rgba(236, 112, 195, 0.22)' : 'rgba(104, 234, 199, 0.2)');
  scanGradient.addColorStop(1, 'rgba(104, 234, 199, 0)');
  ctx.fillStyle = scanGradient;
  ctx.fillRect(feedX + 1, scanY - 5, feedW - 2, 10);

  if (glitch) {
    // Split the present and future into displaced horizontal slices.
    const glitchDrift = Math.sin(phaseSeconds * 8.5) * 5;
    const bands = [
      { y: 76 + glitchDrift, h: 5, x: 8, color: 'rgba(255, 88, 174, 0.30)' },
      { y: 111 - glitchDrift * 0.7, h: 8, x: -6, color: 'rgba(71, 233, 220, 0.25)' },
      { y: 153 + glitchDrift * 0.45, h: 4, x: 12, color: 'rgba(255, 88, 174, 0.38)' },
      { y: 182 - glitchDrift * 0.6, h: 7, x: -10, color: 'rgba(71, 233, 220, 0.24)' },
    ];
    for (const band of bands) {
      ctx.fillStyle = band.color;
      ctx.fillRect(feedX + band.x, band.y, feedW, band.h);
      ctx.fillStyle = 'rgba(240, 120, 206, 0.16)';
      ctx.fillRect(feedX + band.x + 4, band.y + 1, feedW - 8, 1);
    }
    ctx.fillStyle = 'rgba(255, 111, 178, 0.1)';
    ctx.fillRect(16, 43, 480, 157);
  }

  ctx.strokeStyle = copy.frameColor;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(feedX, feedY, feedW, feedH);

  ctx.fillStyle = copy.ink;
  ctx.font = '11px monospace';
  ctx.fillText(copy.lines[0], 20, 219);
  ctx.textAlign = 'right';
  ctx.fillText(copy.lines[1], 490, 219);
  ctx.textAlign = 'left';

  ctx.font = 'bold 19px monospace';
  ctx.fillText(copy.headline, 20, 249);
  ctx.font = '11px monospace';
  ctx.fillText(copy.footer, 20, 274);

  ctx.strokeStyle = copy.ink;
  ctx.globalAlpha = 0.75;
  ctx.strokeRect(8, 8, 496, 272);
  ctx.globalAlpha = 1;
}
