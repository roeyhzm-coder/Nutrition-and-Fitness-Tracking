import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthGate } from './components/auth/AuthGate'
import { AppShell } from './components/layout/AppShell'
import { AppDataProvider } from './context/AppDataContext'
import { WorkoutSessionProvider } from './context/WorkoutSessionContext'
import { DashboardPage } from './pages/DashboardPage'
import { WorkoutsPage } from './pages/WorkoutsPage'
import { NutritionPage } from './pages/NutritionPage'
import { ProfilePage } from './pages/ProfilePage'
import { RoutinesPage } from './pages/RoutinesPage'
import { TipsPage } from './pages/TipsPage'

export default function App() {
  return (
    <AuthGate>
    <AppDataProvider>
      <WorkoutSessionProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<DashboardPage />} />
              <Route path="workouts" element={<WorkoutsPage />} />
              <Route path="nutrition" element={<NutritionPage />} />
              <Route path="tips" element={<TipsPage />} />
              <Route path="routines" element={<RoutinesPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="habits" element={<Navigate to="/tips?tab=habits" replace />} />
              <Route path="export" element={<Navigate to="/profile#export" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </WorkoutSessionProvider>
    </AppDataProvider>
    </AuthGate>
  )
}
