import { useEffect, useState } from 'react';
import { getBasePath } from './lib/api';
import { GamePage } from './components/GamePage';
import { AdminPage } from './components/AdminPage';

function isAdminPath(): boolean {
  const path = window.location.pathname;
  return path.endsWith('/admin') || path.endsWith('/admin/');
}

export default function App() {
  const [view, setView] = useState<'game' | 'admin'>(() =>
    isAdminPath() ? 'admin' : 'game'
  );

  useEffect(() => {
    const onPopState = () => {
      setView(isAdminPath() ? 'admin' : 'game');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = (target: 'game' | 'admin') => {
    const base = getBasePath();
    const nextUrl = target === 'admin' ? `${base}/admin` : `${base || '/'}`;
    window.history.pushState({}, '', nextUrl);
    setView(target);
  };

  if (view === 'admin') {
    return <AdminPage onBackToGame={() => navigateTo('game')} />;
  }

  return <GamePage onOpenAdmin={() => navigateTo('admin')} />;
}
