import { PageHeader } from '../components/layout/PageHeader'
import { SyncStatusBar } from '../components/layout/SyncStatusBar'
import { WeightTrendCard } from '../components/dashboard/WeightTrendCard'
import { DeloadNotice } from '../components/workouts/DeloadCard'
import { AiCheckinBadge } from '../components/dashboard/AiCheckinBadge'
import { DailyWeightCard } from '../components/dashboard/DailyWeightCard'
import { CycleCard } from '../components/dashboard/CycleCard'
import { WeightFatTracker } from '../components/dashboard/WeightFatTracker'
import { WeeklyConsistencyTracker } from '../components/dashboard/WeeklyConsistencyTracker'
import { FinishPhaseModal } from '../components/dashboard/FinishPhaseModal'
import { PhaseHistoryCard } from '../components/dashboard/PhaseHistoryCard'
import { TodayWorkoutCard } from '../components/dashboard/TodayWorkoutCard'
import { SkillFocusRow } from '../components/dashboard/SkillFocusRow'
import { BlockStatusPill } from '../components/dashboard/BlockStatusPill'
import { WorkoutHistoryCard } from '../components/workouts/WorkoutHistoryCard'
import { MorningConsistencySummary } from '../components/morning/MorningConsistency'
import { useAppData } from '../context/AppDataContext'
import { useState } from 'react'

export function DashboardPage() {
  const { weightLogs } = useAppData()
  const [finishOpen, setFinishOpen] = useState(false)

  return (
    <>
      <PageHeader title="דשבורד" />
      <AiCheckinBadge />

      <div className="space-y-5 px-4 py-5">
        <BlockStatusPill />
        <SkillFocusRow />
        <DeloadNotice />

        <WeightTrendCard />
        <DailyWeightCard />

        <TodayWorkoutCard />

        <WorkoutHistoryCard limit={3} />
        <WeeklyConsistencyTracker />
        <MorningConsistencySummary />

        <CycleCard onFinish={() => setFinishOpen(true)} />
        <PhaseHistoryCard />

        <WeightFatTracker entries={weightLogs} />

        <SyncStatusBar />
      </div>

      <FinishPhaseModal
        open={finishOpen}
        onClose={() => setFinishOpen(false)}
      />
    </>
  )
}
