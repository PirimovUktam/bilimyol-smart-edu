import { AuthProvider } from './core/context/AuthContext';
import { AppRouter } from './app/router/AppRouter';
import { AppErrorBoundary } from './presentation/components/AppErrorBoundary';
import { PreferencesDocumentSync } from './presentation/components/PreferencesBar';

export function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <PreferencesDocumentSync />
        <AppRouter />
      </AuthProvider>
    </AppErrorBoundary>
  );
}

export default App;
