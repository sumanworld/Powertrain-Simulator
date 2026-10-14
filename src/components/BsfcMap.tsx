import React, { useEffect, useRef } from 'react';
import { fullTorque, limit } from '../sim/physics';

interface BsfcMapProps {
  rpm: number;
  torque: number;
  bsfc: number;
  fuelLph: number;
  fuelL100km: number;
  topTorqueActive: boolean;
}

export const BsfcMap: React.FC<BsfcMapProps> = ({
  rpm,
  torque,
  bsfc,
  fuelLph,
  fuelL100km,
  topTorqueActive
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ca = canvasRef.current;
    if (!ca) return;
    const w = ca.getBoundingClientRect().width || 560;
    const h = 260;
    const d = Math.min(window.devicePixelRatio || 1, 2);

    if (ca.width !== Math.round(w * d) || ca.height !== h * d) {
      ca.width = Math.round(w * d);
      ca.height = h * d;
    }
    const cx = ca.getContext('2d');
    if (!cx) return;

    cx.setTransform(d, 0, 0, d, 0, 0);
    cx.clearRect(0, 0, w, h);

    const padL = 50;
    const padR = 25;
    const padT = 25;
    const padB = 40;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const minRpm = 500;
    const maxRpm = 2100;
    const maxTorque = 2600;

    const toX = (r: number) => padL + ((r - minRpm) / (maxRpm - minRpm)) * plotW;
    const toY = (t: number) => padT + plotH - (Math.max(0, t) / maxTorque) * plotH;

    // Grid lines & labels
    cx.font = '11px system-ui';
    cx.textAlign = 'right';
    for (const tVal of [0, 500, 1000, 1500, 2000, 2500]) {
      const y = toY(tVal);
      cx.strokeStyle = '#243444';
      cx.lineWidth = 1;
      cx.beginPath();
      cx.moveTo(padL, y);
      cx.lineTo(w - padR, y);
      cx.stroke();

      cx.fillStyle = '#8ca3b4';
      cx.fillText(String(tVal), padL - 8, y + 4);
    }

    cx.textAlign = 'center';
    for (const rVal of [600, 800, 1000, 1200, 1400, 1600, 1800, 2000]) {
      const x = toX(rVal);
      cx.strokeStyle = '#243444';
      cx.lineWidth = 1;
      cx.beginPath();
      cx.moveTo(x, padT);
      cx.lineTo(x, padT + plotH);
      cx.stroke();

      cx.fillStyle = '#8ca3b4';
      cx.fillText(String(rVal), x, padT + plotH + 16);
    }

    // Eco sweet spot zone background (1000-1300 RPM, 1200-2200 Nm)
    const xEco1 = toX(1000);
    const xEco2 = toX(1300);
    const yEcoTop = toY(2200);
    const yEcoBottom = toY(1200);

    const grad = cx.createRadialGradient(
      (xEco1 + xEco2) / 2,
      (yEcoTop + yEcoBottom) / 2,
      10,
      (xEco1 + xEco2) / 2,
      (yEcoTop + yEcoBottom) / 2,
      plotW * 0.35
    );
    grad.addColorStop(0, 'rgba(46, 160, 115, 0.35)');
    grad.addColorStop(0.5, 'rgba(30, 100, 75, 0.20)');
    grad.addColorStop(1, 'rgba(18, 50, 40, 0.02)');
    cx.fillStyle = grad;
    cx.fillRect(padL, padT, plotW, plotH);

    // Sweet spot boundary pill
    cx.strokeStyle = '#62d8aa80';
    cx.setLineDash([4, 4]);
    cx.strokeRect(xEco1, yEcoTop, xEco2 - xEco1, yEcoBottom - yEcoTop);
    cx.setLineDash([]);
    cx.fillStyle = '#9fe8cc';
    cx.fillText('Eco Island · ≤188 g/kWh', (xEco1 + xEco2) / 2, yEcoTop + 18);

    // Standard Full Torque Curve
    cx.lineWidth = 2.5;
    cx.strokeStyle = '#74def0';
    cx.beginPath();
    for (let r = 600; r <= 2000; r += 20) {
      const t = fullTorque(r, false);
      const x = toX(r);
      const y = toY(t);
      if (r === 600) cx.moveTo(x, y);
      else cx.lineTo(x, y);
    }
    cx.stroke();

    // Top Torque Curve (+200 Nm in gears 7..12)
    cx.lineWidth = 2;
    cx.strokeStyle = '#ffb665';
    cx.setLineDash([5, 4]);
    cx.beginPath();
    for (let r = 600; r <= 2000; r += 20) {
      const t = fullTorque(r, true);
      const x = toX(r);
      const y = toY(t);
      if (r === 600) cx.moveTo(x, y);
      else cx.lineTo(x, y);
    }
    cx.stroke();
    cx.setLineDash([]);

    // Curve Labels
    cx.fillStyle = '#74def0';
    cx.textAlign = 'left';
    cx.fillText('Rated Max (2,200 Nm)', toX(1350), toY(2200) - 8);

    cx.fillStyle = '#ffb665';
    cx.fillText('Top Torque (2,400 Nm)', toX(1020), toY(2400) - 7);

    // Current operating point dot
    const curX = toX(limit(rpm, minRpm, maxRpm));
    const curY = toY(limit(torque, 0, maxTorque));

    // Glow crosshairs
    cx.strokeStyle = topTorqueActive ? '#ffb66566' : '#62d8ee66';
    cx.lineWidth = 1;
    cx.beginPath();
    cx.moveTo(padL, curY);
    cx.lineTo(w - padR, curY);
    cx.moveTo(curX, padT);
    cx.lineTo(curX, padT + plotH);
    cx.stroke();

    // Glowing dot
    cx.fillStyle = topTorqueActive ? '#ffc076' : '#62d8ee';
    cx.shadowColor = topTorqueActive ? '#ffaa44' : '#52d8ee';
    cx.shadowBlur = 10;
    cx.beginPath();
    cx.arc(curX, curY, 6, 0, Math.PI * 2);
    cx.fill();
    cx.shadowBlur = 0;

    cx.strokeStyle = '#ffffff';
    cx.lineWidth = 1.5;
    cx.beginPath();
    cx.arc(curX, curY, 6, 0, Math.PI * 2);
    cx.stroke();

    // Legend / Axes notes
    cx.fillStyle = '#8ea7ba';
    cx.font = '11px system-ui';
    cx.textAlign = 'left';
    cx.fillText('Engine Speed [rpm]', padL + 4, padT + plotH + 32);
    cx.textAlign = 'right';
    cx.fillText('Shaft Torque [Nm]', padL + 85, padT + 12);
  }, [rpm, torque, topTorqueActive]);

  return (
    <section className="card" style={{ marginTop: '14px' }}>
      <div className="lab-heading">
        <div>
          <p className="eyebrow">OM 471 Fuel Economy & Operating Map</p>
          <h3>Brake-Specific Fuel Consumption (BSFC)</h3>
        </div>
        {topTorqueActive && (
          <span
            style={{
              padding: '6px 14px',
              background: '#493217',
              color: '#ffc885',
              border: '1px solid #946835',
              borderRadius: '5px',
              fontWeight: 600,
              fontSize: '13px'
            }}
          >
            TOP TORQUE ACTIVE (+200 Nm)
          </span>
        )}
      </div>

      <p className="small" style={{ marginBottom: '14px' }}>
        The OM 471 third-generation engine delivers peak thermal efficiency in the <strong>1,000–1,250 rpm</strong> eco sweet spot.
        Operating inside this island achieves specific consumption below <strong>188 g/kWh</strong>.
      </p>

      <div style={{ position: 'relative', width: '100%', minHeight: '260px' }}>
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '260px', display: 'block', borderRadius: '6px', background: '#09131d' }}
        />
      </div>

      <div className="decision-values" style={{ margin: '14px 0 0' }}>
        <div>
          <label>Engine Speed</label>
          <strong>{Math.round(rpm).toLocaleString()}</strong>
          <small>rpm</small>
        </div>
        <div>
          <label>Shaft Torque</label>
          <strong>{Math.round(torque).toLocaleString()}</strong>
          <small>Nm</small>
        </div>
        <div>
          <label>Specific Consumption</label>
          <strong>{bsfc > 0 ? bsfc : '—'}</strong>
          <small>g/kWh</small>
        </div>
        <div>
          <label>Instant Consumption</label>
          <strong>{fuelLph}</strong>
          <small>L/h</small>
        </div>
        <div>
          <label>Distance Rate</label>
          <strong>{fuelL100km}</strong>
          <small>L/100km</small>
        </div>
      </div>
    </section>
  );
};
