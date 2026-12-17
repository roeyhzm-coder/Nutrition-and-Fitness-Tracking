import { PageHeader } from '../components/layout/PageHeader'
import { SyncStatusBar } from '../components/layout/SyncStatusBar'
import { MeasurementReminder } from '../components/dashboard/MeasurementReminder'
import { WeeklyConsistencyTracker } from '../components/dashboard/WeeklyConsistencyTracker'
import { SkillFocusRow } from '../components/dashboard/SkillFocusRow'
import { BlockProgressCard } from '../components/dashboard/BlockProgressCard'
import { CurrentFocusCard } from '../components/dashboard/CurrentFocusCard'
import { WeightCard } from '../components/dashboard/WeightCard'

export function DashboardPage() {
  return (
    <>
      <PageHeader title="דשבורד" />
      <MeasurementReminder />

      <div className="space-y-5 px-4 py-5">
        <BlockProgressCard />
        <SkillFocusRow />
        <WeightCard />
        <WeeklyConsistencyTracker />
        <CurrentFocusCard />
        <SyncStatusBar />
      </div>
    </>
  )
}
