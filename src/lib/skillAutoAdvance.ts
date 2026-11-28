/**
 * Auto-advance: right after a workout is saved (or Morning Routine B is
 * completed) every focused track whose active stage reached 100% is promoted —
 * the stage becomes mastered and the next stage takes over the track's slot
 * (lib/skillSlots swaps it into the plan, so the next workout of that type
 * already holds the new exercise and targets). A snapshot of the touched track
 * allows a one-tap undo.
 */

import {
  activateTier,
  evaluateSkillTree,
  liveNodes,
  masterTier,
  type SkillBranch,
  type SkillDataSources,
  type SkillNode,
  type SkillTreeState,
} from './skillTree'

export type StageAdvance = {
  branchId: string
  branchTitle: string
  fromTitle: string
  /** Next stage now in focus (null = the track is fully mastered). */
  toTitle: string | null
  /** Exercise the next stage puts into the plan. */
  exerciseName: string | null
}

/** Pre-advance copy of every touched track (branch + its stages). */
export type AdvanceSnapshot = {
  branches: SkillBranch[]
  nodes: SkillNode[]
}

export function autoAdvanceSkillTree(
  tree: SkillTreeState,
  sources: SkillDataSources,
): { tree: SkillTreeState; advances: StageAdvance[]; snapshot: AdvanceSnapshot } {
  let next = tree
  const advances: StageAdvance[] = []
  const snapshot: AdvanceSnapshot = { branches: [], nodes: [] }
  for (const e of evaluateSkillTree(tree, sources)) {
    if (e.focus !== 'active' || !e.activeNode?.gateReady) continue
    const current = e.activeNode.node
    snapshot.branches.push(e.branch)
    snapshot.nodes.push(...liveNodes(tree, e.branch.id))
    const following = liveNodes(tree, e.branch.id).find(
      (n) => n.order > current.order && n.tierStatus !== 'mastered',
    )
    if (following) {
      next = activateTier(next, following.id, { slotsApplied: true })
    } else {
      next = masterTier(next, current.id)
    }
    advances.push({
      branchId: e.branch.id,
      branchTitle: e.branch.title,
      fromTitle: current.title,
      toTitle: following?.title ?? null,
      exerciseName: following?.slots[0]?.exercises[0]?.name ?? null,
    })
  }
  return { tree: next, advances, snapshot }
}

/** Undo: put every snapshotted track back exactly as it was (stamped newer so it wins sync). */
export function restoreAdvanceSnapshot(tree: SkillTreeState, snapshot: AdvanceSnapshot): SkillTreeState {
  const at = new Date().toISOString()
  const branches = { ...tree.branches }
  for (const b of snapshot.branches) branches[b.id] = { ...b, updatedAt: at }
  const nodes = { ...tree.nodes }
  for (const n of snapshot.nodes) nodes[n.id] = { ...n, updatedAt: at }
  return { ...tree, branches, nodes }
}

/** "שלב הושלם! עברנו אוטומטית לשלב הבא: …" */
export function describeAdvances(advances: StageAdvance[]): string {
  return advances
    .map((a) =>
      a.toTitle
        ? `שלב הושלם! עברנו אוטומטית לשלב הבא: ${a.toTitle}`
        : `🏆 ${a.branchTitle} נשלט במלואו!`,
    )
    .join(' · ')
}
