import { Link } from 'react-router-dom'
import { Target } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { liveBranches, liveNodes } from '../../lib/skillTree'

/** Skills in focus, read from the skill tree (the one place that manages focus). */
export function SkillFocusRow() {
  const { skillTree } = useAppData()
  // Every focused track, also one that is trained outside the workouts (splits).
  const items = liveBranches(skillTree)
    .filter((b) => b.status === 'active_focus')
    .flatMap((b) => {
      const nodes = liveNodes(skillTree, b.id)
      const node = nodes.find((n) => n.tierStatus === 'active')
      return node ? [{ nodeId: node.id, branchTitle: b.title, order: node.order, tierCount: nodes.length }] : []
    })
  if (!items.length) return null
  return (
    <Link to="/workouts?view=skills" className="flex flex-wrap gap-2" aria-label="מיומנויות בפוקוס">
      {items.map((item) => (
        <span
          key={item.nodeId}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-indigo-100 bg-white px-3 text-xs font-medium text-text"
        >
          <Target className="size-3.5 text-indigo-600" strokeWidth={2} />
          {item.branchTitle}
          <span className="text-muted">
            שלב {item.order}/{item.tierCount}
          </span>
        </span>
      ))}
    </Link>
  )
}
