import { Outlet } from 'react-router-dom'
import { BottomNav } from './BottomNav'
import { ActiveWorkoutTracker } from '../workouts/ActiveWorkoutTracker'
import { SyncNoticeToast } from './SyncNoticeToast'
import { SyncStatusBar } from './SyncStatusBar'
import { SkillAutoAdvance, SkillPlanSync } from '../skills/useSkillTree'

export function AppShell() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col bg-transparent" dir="rtl">
      <div className="flex-1 pb-[calc(10rem+env(safe-area-inset-bottom,0px))]">
        <SyncStatusBar onlyProblems />
        <Outlet />
      </div>
      <SkillPlanSync />
      <BottomNav />
      <ActiveWorkoutTracker />
      <SyncNoticeToast />
      <SkillAutoAdvance />
    </div>
  )
}
