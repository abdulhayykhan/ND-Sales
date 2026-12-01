import React, { Suspense, lazy, useCallback, useState } from 'react';
import { DeviceSetupModal } from './components/auth/DeviceSetupModal';
import { FirebaseSetupGuide } from './components/auth/FirebaseSetupGuide';
import { LoginScreen } from './components/auth/LoginScreen';
import { Navbar } from './components/common/Navbar';
import { Toast, ToastMessage } from './components/common/Toast';
import { ReceptionWorkspace } from './components/reception/ReceptionWorkspace';
import { AuthProvider, useAuth } from './context/AuthContext';

const AdminWorkspace = lazy(() =>
  import('./components/admin/AdminWorkspace').then((m) => ({
    default: m.AdminWorkspace,
  }))
);

const AppShell: React.FC = () => {
  const { isConfigured, loading, user, device, needsDeviceRegistration } =
    useAuth();
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showSuccess = useCallback((text: string) => {
    setToast({ id: Date.now(), type: 'success', text });
  }, []);

  const showError = useCallback((text: string) => {
    setToast({ id: Date.now(), type: 'error', text });
  }, []);

  if (!isConfigured) {
    return <FirebaseSetupGuide />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-navy flex flex-col items-center justify-center gap-3 p-4">
        <img
          src="/logo.webp"
          alt="ND-Sales"
          className="w-14 h-14 rounded-2xl object-contain bg-white p-1.5 border-2 border-gold/40 animate-pulse"
        />
        <p className="text-xs font-mono tracking-widest uppercase text-dim">
          Loading ND-Sales...
        </p>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  if (needsDeviceRegistration || !device) {
    return <DeviceSetupModal />;
  }

  return (
    <div className="min-h-screen bg-navy text-cream">
      <Navbar />
      <main>
        {user.role === 'admin' ? (
          <Suspense
            fallback={
              <div className="max-w-7xl mx-auto px-4 py-12 text-center text-xs font-mono text-dim">
                Loading Admin Analytics...
              </div>
            }
          >
            <AdminWorkspace onSuccess={showSuccess} onError={showError} />
          </Suspense>
        ) : (
          <ReceptionWorkspace onSuccess={showSuccess} onError={showError} />
        )}
      </main>
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
};

export function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}

export default App;
