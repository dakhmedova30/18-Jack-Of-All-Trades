import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { NotificationsProvider } from '../hooks/useNotifications';
import { ClosedSidebar } from './ClosedSidebar';
import { Sidebar } from './Sidebar';

export function AppLayout() {
  const { pathname } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(
    () => !window.matchMedia('(max-width: 720px)').matches,
  );
  const [previousPathname, setPreviousPathname] = useState(pathname);
  const sidebarRailRef = useRef<HTMLDivElement>(null);

  if (previousPathname !== pathname) {
    setPreviousPathname(pathname);
    if (window.matchMedia('(max-width: 720px)').matches) setSidebarOpen(false);
  }

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 720px)');
    function closeOnMobile(event: MediaQueryListEvent) {
      if (event.matches) setSidebarOpen(false);
    }

    mobileQuery.addEventListener('change', closeOnMobile);
    return () => mobileQuery.removeEventListener('change', closeOnMobile);
  }, []);

  useEffect(() => {
    if (!sidebarOpen || !window.matchMedia('(max-width: 720px)').matches) return;

    function closeOnOutsidePointer(event: PointerEvent) {
      if (!sidebarRailRef.current?.contains(event.target as Node)) {
        setSidebarOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setSidebarOpen(false);
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [sidebarOpen]);

  return (
    <NotificationsProvider>
      <div className={`app${sidebarOpen ? '' : ' app--sidebar-hidden'}`}>
        {sidebarOpen && (
          <button
            type="button"
            className="sidebar-backdrop"
            aria-label="Close navigation"
            onClick={() => setSidebarOpen(false)}
          />
        )}
        <div
          ref={sidebarRailRef}
          className={`sidebar-rail${sidebarOpen ? '' : ' sidebar-rail--closed'}`}
        >
          <div
            className={`sidebar-view sidebar-view--open${sidebarOpen ? '' : ' sidebar-view--inactive'}`}
            aria-hidden={!sidebarOpen}
            inert={!sidebarOpen}
          >
            <Sidebar onClose={() => setSidebarOpen(false)} active={sidebarOpen} />
          </div>
          <div
            className={`sidebar-view sidebar-view--closed${sidebarOpen ? ' sidebar-view--inactive' : ''}`}
            aria-hidden={sidebarOpen}
            inert={sidebarOpen}
          >
            <ClosedSidebar onOpen={() => setSidebarOpen(true)} active={!sidebarOpen} />
          </div>
        </div>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </NotificationsProvider>
  );
}
