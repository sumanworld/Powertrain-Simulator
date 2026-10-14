import React from 'react';
import { CalculatedValues } from '../types';

interface MetricsProps {
  calc: CalculatedValues;
  torqueDesc: string;
  speedDesc: string;
}

export const Metrics: React.FC<MetricsProps> = ({ calc, torqueDesc, speedDesc }) => {
  const n = (v: number, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });

  return (
    <section className="metrics" aria-label="Calculated operating point">
      <div className="metric">
        <label>Engine shaft torque</label>
        <strong id="torque">{n(calc.torque)}</strong>
        <span className="unit">Nm</span>
        <div className="desc" id="torque-desc">
          {torqueDesc}
        </div>
      </div>

      <div className="metric">
        <label>Engine shaft power</label>
        <strong id="power">{n(calc.power)}</strong>
        <span className="unit">kW</span>
        <div className="desc">Torque × RPM / 9,549.3</div>
      </div>

      <div className="metric">
        <label>Road speed</label>
        <strong id="speed">{n(Math.abs(calc.speed), 1)}</strong>
        <span className="unit">km/h</span>
        <div className="desc" id="speed-desc">
          {speedDesc}
        </div>
      </div>

      <div className="metric">
        <label>Total driven-wheel torque</label>
        <strong id="wheel-torque">{n(calc.wheelTorque)}</strong>
        <span className="unit">Nm</span>
        <div className="desc">Both rear sides combined</div>
      </div>
    </section>
  );
};
