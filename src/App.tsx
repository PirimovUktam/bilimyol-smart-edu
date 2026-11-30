import { AuthProvider } from './core/context/AuthContext';
import { AppRouter } from './app/router/AppRouter';
import { AppErrorBoundary } from './presentation/components/AppErrorBoundary';
import { PreferencesBar } from './presentation/components/PreferencesBar';

export function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <PreferencesBar />
        <AppRouter />
      </AuthProvider>
    </AppErrorBoundary>
  );
}

export default App;
