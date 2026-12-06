import { Loader2 } from 'lucide-react';
import { useAuth } from './hooks/useAuth';
import { useTheme } from './hooks/useTheme';
import { AuthScreen } from './components/AuthScreen';
import { SidebarShell } from './components/SidebarShell';

export function App() {
  const { user, loading, signIn, signUp, signOut } = useAuth();
  const { dark, toggleTheme } = useTheme();

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-[#f8f9fb] dark:bg-[#1c1e24]">
        <Loader2 className="h-5 w-5 animate-spin text-blue-500" />
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onSignIn={signIn} onSignUp={signUp} />;
  }

  return (
    <SidebarShell
      user={user}
      dark={dark}
      onToggleTheme={toggleTheme}
      onSignOut={signOut}
    />
  );
}
