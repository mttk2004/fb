import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { LazyMotion, MotionConfig } from 'motion/react';
import { queryClient } from '@/app/queryClient';
import { App } from '@/app/App';
import { ErrorBoundary } from '@/components/feedback/ErrorBoundary';
import '@/index.css';

const loadMotionFeatures = () => import('@/lib/motionFeatures').then((res) => res.default);

// Initialize theme class on html tag
const savedTheme = localStorage.getItem('fb_theme') || 'light';
if (savedTheme === 'dark') {
  document.documentElement.classList.add('dark');
  document.documentElement.classList.remove('light');
} else {
  document.documentElement.classList.remove('dark');
  document.documentElement.classList.add('light');
}

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || 'facebook-mini-google-client-id.apps.googleusercontent.com';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <GoogleOAuthProvider clientId={googleClientId}>
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion="user">
          <LazyMotion features={loadMotionFeatures} strict>
            <BrowserRouter
              future={{
                v7_startTransition: true,
                v7_relativeSplatPath: true,
              }}
            >
              <ErrorBoundary>
                <App />
              </ErrorBoundary>
            </BrowserRouter>
          </LazyMotion>
        </MotionConfig>
      </QueryClientProvider>
    </GoogleOAuthProvider>
  </React.StrictMode>
);
