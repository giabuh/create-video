import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {createBrowserRouter, Navigate, RouterProvider} from 'react-router';
import {setNavigate, useServerEvents} from './api/events.ts';
import {Layout} from './shell/Layout.tsx';
import {HomeScreen} from './screens/Home/Home.tsx';
import {ProjectsScreen} from './screens/Projects/Projects.tsx';
import {ThemeProvider, Toaster} from './ui/index.ts';

const queryClient = new QueryClient({defaultOptions: {queries: {staleTime: 5_000, refetchOnWindowFocus: false, retry: 1}}});

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      {path: '/', element: <HomeScreen />},
      {path: '/projects', element: <ProjectsScreen />},
      {path: '/p/:slug', lazy: async () => ({Component: (await import('./screens/Editor/Editor.tsx')).EditorScreen})},
      {path: '/p/:slug/renders', lazy: async () => ({Component: (await import('./screens/Renders/Renders.tsx')).RendersScreen})},
      {path: '/library', lazy: async () => ({Component: (await import('./screens/Library/Library.tsx')).LibraryScreen})},
      {path: '/voices', lazy: async () => ({Component: (await import('./screens/Voices/Voices.tsx')).VoicesScreen})},
      {path: '/settings', lazy: async () => ({Component: (await import('./screens/Settings/Settings.tsx')).SettingsScreen})},
      {path: '/ui', lazy: async () => ({Component: (await import('./screens/UiGallery/UiGallery.tsx')).UiGallery})},
      {path: '*', element: <Navigate to="/" replace />},
    ],
  },
]);
setNavigate((to) => void router.navigate(to, {viewTransition: true}));

function Events(): null { useServerEvents(); return null; }

export const App = (): React.JSX.Element => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <Events />
      <RouterProvider router={router} />
      <Toaster />
    </ThemeProvider>
  </QueryClientProvider>
);
