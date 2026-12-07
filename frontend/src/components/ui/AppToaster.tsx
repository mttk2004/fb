import React from 'react';
import { Toaster } from 'sonner';
import { useThemeStore } from '@/features/theme/useThemeStore';

export const AppToaster: React.FC = () => {
  const { theme } = useThemeStore();

  return (
    <Toaster
      position="bottom-left"
      theme={theme}
      closeButton
      gap={10}
      offset={20}
      toastOptions={{
        classNames: {
          toast: 'orbi-toast',
          title: 'orbi-toast-title',
          description: 'orbi-toast-description',
          closeButton: 'orbi-toast-close',
        },
      }}
    />
  );
};
