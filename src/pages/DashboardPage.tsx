import { PageHeader } from '../components/layout/PageHeader'
import { SyncStatusBar } from '../components/layout/SyncStatusBar'
import { WeightTrendCard } from '../components/dashboard/WeightTrendCard'
import { DeloadNotice } from '../components/workouts/DeloadCard'
import { AiCheckinBadge } from '../components/dashboard/AiCheckinBadge'
import { DailyWeightCard } from '../components/dashboard/DailyWeightCard'
import { WeightFatTracker } from '../components/dashboard/WeightFatTracker'
import { WeeklyConsistencyTracker } from '../components/dashboard/WeeklyConsistencyTracker'
import { SkillFocusRow } from '../components/dashboard/SkillFocusRow'
import { BlockProgressCard } from '../components/dashboard/BlockProgressCard'
import { WorkoutHistoryCard } from '../components/workouts/WorkoutHistoryCard'
import { MorningConsistencySummary } from '../components/morning/MorningConsistency'
import { useAppData } from '../context/AppDataContext'

export function DashboardPage() {
  const { weightLogs } = useAppData()

  return (
    <>
      <PageHeader title="דשבורד" />
      <AiCheckinBadge />

      <div className="space-y-5 px-4 py-5">
        <BlockProgressCard />
        <SkillFocusRow />
        <DeloadNotice />

        <WeightTrendCard />
        <DailyWeightCard />

        <WorkoutHistoryCard limit={3} />
        <WeeklyConsistencyTracker />
        <MorningConsistencySummary />

        <WeightFatTracker entries={weightLogs} />

        <SyncStatusBar />
      </div>
    </>
  )
}
