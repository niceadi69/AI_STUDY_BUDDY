import { useState } from 'react';
import { Card, CardHeader } from '../ui/Card.tsx';
import { Badge } from '../ui/Badge.tsx';

interface StudyChartProps {
  labels: string[];
  values: number[];
  goalHours?: number;
}

export function StudyChart({ labels, values, goalHours = 2.5 }: StudyChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const maxVal = Math.max(goalHours + 1, ...values, 1);
  const total = values.reduce((acc, v) => acc + v, 0);
  const avg = total / Math.max(1, values.length);
  const goalPct = (goalHours / maxVal) * 100;

  return (
    <Card style={{ padding: 22 }} className="animate-slide-up stagger-2">
      <CardHeader
        title="Weekly Study Activity"
        subtitle="Focused hours logged across AI chat, notes, and quizzes"
        action={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Badge variant="accent">
              <span className="tabular-nums">{total.toFixed(1)} hrs total</span>
            </Badge>
            <Badge variant="neutral">
              <span className="tabular-nums">avg {avg.toFixed(1)}h/day</span>
            </Badge>
          </div>
        }
      />

      <div style={{ position: 'relative', paddingTop: 22, paddingBottom: 6 }}>
        {/* Goal reference line */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: `calc(34px + ${goalPct}% * 0.72)`,
            borderTop: '1.5px dashed var(--accent-border)',
            pointerEvents: 'none',
            zIndex: 1,
          }}
        >
          <span
            style={{
              position: 'absolute',
              right: 0,
              top: -19,
              fontSize: 10.5,
              fontWeight: 600,
              color: 'var(--accent-text)',
              background: 'var(--accent-soft)',
              padding: '1px 7px',
              borderRadius: 999,
            }}
          >
            Goal {goalHours}h
          </span>
        </div>

        {/* Bars */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${labels.length}, minmax(0, 1fr))`,
            gap: 12,
            height: 205,
            alignItems: 'end',
            position: 'relative',
            zIndex: 2,
          }}
        >
          {labels.map((label, idx) => {
            const value = values[idx] ?? 0;
            const barPct = Math.max(8, (value / maxVal) * 76);
            const isHovered = hoveredIndex === idx;
            const metGoal = value >= goalHours;
            return (
              <div
                key={label}
                onMouseEnter={() => setHoveredIndex(idx)}
                onMouseLeave={() => setHoveredIndex(null)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  height: '100%',
                  gap: 8,
                  cursor: 'default',
                }}
              >
                <span
                  className="tabular-nums"
                  style={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: isHovered ? 'var(--accent-text)' : 'var(--text-muted)',
                    opacity: isHovered || metGoal ? 1 : 0.72,
                    transform: isHovered ? 'translateY(-2px)' : 'none',
                    transition: 'all var(--transition-fast)',
                  }}
                >
                  {value.toFixed(1)}h
                </span>
                <div
                  style={{
                    width: '100%',
                    maxWidth: 46,
                    height: '76%',
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'center',
                  }}
                >
                  <div
                    className="chart-bar-animated"
                    style={{
                      width: '100%',
                      height: `${Math.min(100, (barPct / 76) * 100)}%`,
                      borderRadius: '10px 10px 5px 5px',
                      background: metGoal
                        ? 'var(--accent-gradient)'
                        : isHovered
                          ? 'var(--accent-primary)'
                          : 'var(--accent-soft-hover)',
                      boxShadow: metGoal && isHovered ? 'var(--shadow-accent)' : 'none',
                      transform: isHovered ? 'scaleX(1.06)' : 'scaleX(1)',
                      transition: 'all var(--transition-fast)',
                      animationDelay: `${idx * 55}ms`,
                    }}
                  />
                </div>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: isHovered ? 700 : 500,
                    color: isHovered ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
