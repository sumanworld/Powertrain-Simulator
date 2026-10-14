import React from 'react';
import { CalculatedValues } from '../types';

interface MechanismCardProps {
  calc: CalculatedValues;
  mechanismExplain: string;
  engineAngle: number;
}

const PHASES = [0, (Math.PI * 4) / 3, (Math.PI * 8) / 3, (Math.PI * 8) / 3 + Math.PI * 2, (Math.PI * 4) / 3 + Math.PI * 2, Math.PI * 2];
const STROKE_NAMES = ['Intake', 'Comp.', 'Power', 'Exhaust'];
const STROKE_COLORS = ['#73bddb', '#b09bdb', '#ffa956', '#91a6b2'];

export const MechanismCard: React.FC<MechanismCardProps> = ({ calc, mechanismExplain, engineAngle }) => {
  const n = (v: number, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });

  return (
    <section className="card">
      <h3 id="mechanism-title">What the numbers mean</h3>
      <div className="equation" id="equation">
        Gearbox input: {n(calc.input)} rpm
        <br />
        Output: {n(calc.output)} rpm · ratio {calc.ratio ? calc.ratio.toFixed(3) : 'neutral'}
        <br />
        Rear wheels: {n(calc.output)} ÷ 2.611 = {n(calc.wheel)} rpm
        <br />
        Left {n(calc.left)} rpm · right {n(calc.right)} rpm
      </div>

      <p className="explain" id="mechanism-explain">
        {mechanismExplain}
      </p>

      <div id="cylinder-strip" aria-label="Cylinder cycle stages">
        {Array.from({ length: 6 }, (_, i) => {
          const cyc = (((engineAngle + PHASES[i]) % (Math.PI * 4)) + Math.PI * 4) % (Math.PI * 4);
          const stroke = Math.floor(cyc / Math.PI);
          const safeStroke = Math.min(3, Math.max(0, stroke));
          return (
            <span key={i} style={{ borderColor: STROKE_COLORS[safeStroke] }}>
              {i + 1}
              <br />
              {STROKE_NAMES[safeStroke]}
            </span>
          );
        })}
      </div>

      <p className="small" id="cycle-key">
        Engine cycle: blue intake · violet compression · orange power · gray exhaust. Conventional inline-six phasing, illustrated.
      </p>
    </section>
  );
};
