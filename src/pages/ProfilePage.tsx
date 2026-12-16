import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { PageHeader } from '../components/layout/PageHeader'
import { ProfileCard } from '../components/export/ProfileCard'
import { BodyFatTrackerCard } from '../components/profile/BodyFatTrackerCard'
import { GoalDefinitionCard } from '../components/profile/GoalDefinitionCard'
import { NameMergeCard } from '../components/profile/NameMergeCard'
import { ProgressPhotosCard } from '../components/profile/ProgressPhotosCard'
import { AccountCard } from '../components/profile/AccountCard'
import { SyncCheckCard } from '../components/profile/SyncCheckCard'
import { GoalsEditorCard } from '../components/profile/GoalsEditorCard'
import { LifestyleCard } from '../components/dashboard/LifestyleCard'
import { AiExportPanel } from '../components/export/AiExportPanel'

export function ProfilePage() {
  const { hash } = useLocation()

  useEffect(() => {
    if (!hash) return
    document
      .getElementById(hash.slice(1))
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [hash])

  return (
    <>
      <PageHeader
        title="פרופיל ומדדים"
        subtitle="נתונים אישיים, יעדים, אורח חיים וייצוא"
      />
      <div className="space-y-5 px-4 py-5">
        <section id="goal-definition">
          <GoalDefinitionCard />
        </section>
        <section id="metrics">
          <ProfileCard />
        </section>
        <section id="body-fat">
          <BodyFatTrackerCard />
        </section>
        <section id="photos">
          <ProgressPhotosCard />
        </section>
        <section id="goals">
          <GoalsEditorCard />
        </section>
        <section id="lifestyle">
          <LifestyleCard />
        </section>
        <section id="exercise-names">
          <NameMergeCard />
        </section>
        <section id="account">
          <AccountCard />
        </section>
        <section id="sync-check">
          <SyncCheckCard />
        </section>
        <section id="export">
          <AiExportPanel />
        </section>
        <p className="pt-2 text-center text-[11px] tabular-nums text-muted">
          גרסה <span dir="ltr">{__BUILD_STAMP__}</span>
        </p>
      </div>
    </>
  )
}
