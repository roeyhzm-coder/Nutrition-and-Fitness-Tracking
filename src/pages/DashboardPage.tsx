import { PageHeader } from '../components/layout/PageHeader'
import { SyncStatusBar } from '../components/layout/SyncStatusBar'
import { MeasurementReminder } from '../components/dashboard/MeasurementReminder'
import { WeeklyConsistencyTracker } from '../components/dashboard/WeeklyConsistencyTracker'
import { FocusWeekCard } from '../components/dashboard/FocusWeekCard'
import { SkillFocusRow } from '../components/dashboard/SkillFocusRow'
import { CurrentFocusCard } from '../components/dashboard/CurrentFocusCard'
import { WeightCard } from '../components/dashboard/WeightCard'

export function DashboardPage() {
  return (
    <>
      <PageHeader title="דשבורד" />
      <MeasurementReminder />

      <div className="space-y-5 px-4 py-5">
        <SkillFocusRow />
        <WeightCard />
        <WeeklyConsistencyTracker />
        <FocusWeekCard />
        <CurrentFocusCard />
        <SyncStatusBar />
      </div>
    </>
  )
}
