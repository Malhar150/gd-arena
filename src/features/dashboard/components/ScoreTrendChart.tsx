import { useState, type KeyboardEvent, type MouseEvent } from 'react'
import { useNavigate } from 'react-router'
import { DIFFICULTY_LABELS, formatDateTime, formatShortDate, formatTime } from '../../gd/format'
import type { ScoredGd } from '../stats'
import { useElementWidth } from '../useElementWidth'

// Colours were checked with a palette validator against the card surface: violet-500 passes the
// lightness, chroma and 3:1 contrast checks for a mark on this dark background (violet-400 is too light).
const SURFACE = '#101013'
const LINE = '#8b5cf6'
const GRID = 'rgba(255, 255, 255, 0.08)'
const MUTED_TEXT = '#a1a1aa'

const HEIGHT = 240
const MARGIN = { top: 20, right: 64, bottom: 28, left: 36 }
const Y_TICKS = [0, 25, 50, 75, 100]

const resultsPath = (gd: ScoredGd) => `/app/gd/${gd.id}/results`
const describe = (gd: ScoredGd) => `${gd.overallScore} out of 100 on ${formatDateTime(gd.startedAt)}: ${gd.topic}`

/**
 * Overall score per GD, oldest to newest, with a dashed line at the average. Hover (or focus and use
 * the arrow keys) to read a GD; click or press Enter to open its scorecard. Every value here is also
 * in the GD list below the chart, which is its table view.
 */
export function ScoreTrendChart({ gds }: { gds: readonly ScoredGd[] }) {
  const [containerRef, width] = useElementWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  const navigate = useNavigate()

  const plotWidth = Math.max(0, width - MARGIN.left - MARGIN.right)
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom
  const last = gds.length - 1
  const x = (index: number) => MARGIN.left + (last === 0 ? plotWidth / 2 : (index / last) * plotWidth)
  const y = (score: number) => MARGIN.top + plotHeight - (score / 100) * plotHeight

  const average = Math.round(gds.reduce((sum, gd) => sum + gd.overallScore, 0) / gds.length)
  const points = gds.map((gd, index) => `${x(index)},${y(gd.overallScore)}`)
  const linePath = `M${points.join('L')}`
  const areaPath = `${linePath}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`

  /** The GD nearest the pointer: readers aim at a date, never at a 2px line. */
  function nearestIndex(event: MouseEvent<SVGRectElement>): number {
    const left = event.currentTarget.ownerSVGElement?.getBoundingClientRect().left ?? 0
    const position = (event.clientX - left - MARGIN.left) / (plotWidth || 1)
    return Math.min(last, Math.max(0, Math.round(position * last)))
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = active ?? last
    const moves: Record<string, number> = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: last }
    if (event.key in moves) {
      event.preventDefault()
      setActive(Math.min(last, Math.max(0, moves[event.key])))
    } else if (event.key === 'Enter') {
      navigate(resultsPath(gds[current]))
    }
  }

  const activeGd = active === null ? null : gds[active]

  // Axis labels: dates, or times when every GD on the chart is from the same day. Only the first and
  // last fit on a phone; wider charts also get one in the middle, unless it would repeat an end label.
  const sameDay = formatShortDate(gds[0].startedAt) === formatShortDate(gds[last].startedAt)
  const axisLabel = (index: number) => (sameDay ? formatTime : formatShortDate)(gds[index].startedAt)
  const middle = Math.round(last / 2)
  const showMiddle =
    plotWidth > 360 && last >= 4 && axisLabel(middle) !== axisLabel(0) && axisLabel(middle) !== axisLabel(last)
  const axisLabels = [0, ...(showMiddle ? [middle] : []), last]

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="group"
      aria-label={`Overall score for your last ${gds.length} scored GDs. Use the left and right arrow keys to move between GDs and Enter to open one.`}
      onFocus={() => setActive(current => current ?? last)}
      onBlur={() => setActive(null)}
      onKeyDown={handleKeyDown}
      className="relative rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-400"
      style={{ height: HEIGHT }}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true" className="block overflow-visible">
          {Y_TICKS.map(tick => (
            <g key={tick}>
              <line x1={MARGIN.left} x2={MARGIN.left + plotWidth} y1={y(tick)} y2={y(tick)} stroke={GRID} strokeWidth={1} />
              <text x={MARGIN.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" fontSize={12} fill={MUTED_TEXT} className="tabular-nums">
                {tick}
              </text>
            </g>
          ))}

          {axisLabels.map((index, position) => (
            <text
              key={index}
              x={x(index)}
              y={HEIGHT - 6}
              textAnchor={position === 0 ? 'start' : index === last ? 'end' : 'middle'}
              fontSize={12}
              fill={MUTED_TEXT}
            >
              {axisLabel(index)}
            </text>
          ))}

          <path d={areaPath} fill={LINE} fillOpacity={0.1} />

          {/* The average: a reference line, under the data line, ending in its name and number. */}
          <line
            x1={MARGIN.left}
            x2={MARGIN.left + plotWidth}
            y1={y(average)}
            y2={y(average)}
            stroke={MUTED_TEXT}
            strokeWidth={1.5}
            strokeDasharray="6 4"
          />
          <text x={MARGIN.left + plotWidth + 8} y={y(average)} dy="0.32em" fontSize={12} fill={MUTED_TEXT}>
            Avg {average}
          </text>

          <path d={linePath} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

          {activeGd && active !== null && (
            <line x1={x(active)} x2={x(active)} y1={MARGIN.top} y2={y(0)} stroke="rgba(255, 255, 255, 0.25)" strokeWidth={1} />
          )}

          {gds.map((gd, index) => (
            <circle
              key={gd.id}
              cx={x(index)}
              cy={y(gd.overallScore)}
              r={index === active ? 6 : 4}
              fill={LINE}
              stroke={SURFACE}
              strokeWidth={2}
            />
          ))}

          {/* Only the latest score is labelled; the axis and the tooltip carry the rest. */}
          <text x={x(last)} y={y(gds[last].overallScore) - 12} textAnchor="middle" fontSize={13} fontWeight={600} fill="#f4f4f5">
            {gds[last].overallScore}
          </text>

          <rect
            x={MARGIN.left - 12}
            y={MARGIN.top}
            width={plotWidth + 24}
            height={plotHeight}
            fill="transparent"
            className="cursor-pointer"
            onPointerMove={event => setActive(nearestIndex(event))}
            onPointerLeave={() => setActive(null)}
            onClick={event => navigate(resultsPath(gds[nearestIndex(event)]))}
          />
        </svg>
      )}

      {activeGd && active !== null && (
        <div
          className="pointer-events-none absolute w-56 rounded-xl border border-white/10 bg-zinc-900/95 px-3 py-2.5 shadow-xl"
          style={{
            top: MARGIN.top,
            left: x(active),
            // Flip to the left of the crosshair in the right half, so the tooltip never leaves the card.
            transform: active > last / 2 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)',
          }}
        >
          <p className="text-lg font-semibold text-white">
            {activeGd.overallScore}
            <span className="text-sm font-normal text-zinc-400"> / 100</span>
          </p>
          <p className="mt-0.5 line-clamp-2 text-sm text-zinc-200">{activeGd.topic}</p>
          <p className="mt-1 text-xs text-zinc-400">
            {formatDateTime(activeGd.startedAt)} · {DIFFICULTY_LABELS[activeGd.difficulty]}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500">Click or press Enter to open the scorecard</p>
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {activeGd ? describe(activeGd) : ''}
      </p>
    </div>
  )
}
