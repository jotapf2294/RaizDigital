import { ServiceWorkerNotice } from './ui/components/ServiceWorkerNotice';
import { ToastProvider } from './ui/components/Toast';
import { DatabaseProvider } from './ui/context/DatabaseContext';
import { AppShell } from './ui/shell/AppShell';

export default function App() {
  return (
    <ToastProvider>
      <ServiceWorkerNotice />
      <DatabaseProvider>
        <AppShell />
      </DatabaseProvider>
    </ToastProvider>
  );
}
