import { DatabaseProvider } from './ui/context/DatabaseContext';
import { AppShell } from './ui/shell/AppShell';

export default function App() {
  return (
    <DatabaseProvider>
      <AppShell />
    </DatabaseProvider>
  );
}
