import { Skeleton } from '@heroui/react'

// Line widths cycle so the placeholder does not look like a table of identical bars.
const TITLE_WIDTHS = ['48%', '62%', '40%', '56%']
const META_WIDTHS = ['30%', '38%', '26%', '34%']

export default function SkeletonRows({ rows = 4, className }) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={className}
    >
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, index) => (
        <div className="lf-skel-row" key={index} aria-hidden="true">
          <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
          <div className="lf-skel-row__lines">
            <Skeleton className="h-3.5" style={{ width: TITLE_WIDTHS[index % 4] }} />
            <Skeleton className="h-3" style={{ width: META_WIDTHS[index % 4] }} />
          </div>
          <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  )
}
