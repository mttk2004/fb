import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'primary';
  isLoading?: boolean;
  icon?: React.ReactNode;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Xóa',
  cancelText = 'Hủy',
  variant = 'danger',
  isLoading = false,
  icon,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) onClose();
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, isLoading]);

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <m.div
          key="confirm-modal-wrapper"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4"
        >
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-[#1F1B18]/45 dark:bg-black/65 backdrop-blur-xs"
            onClick={() => !isLoading && onClose()}
          />

          {/* Modal Dialog */}
          <m.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            className="relative w-full max-w-md rounded-3xl bg-surface-light dark:bg-surface-dark shadow-modal border border-divider-light dark:border-divider-dark p-6 z-10"
          >
            <button
              onClick={onClose}
              disabled={isLoading}
              className="absolute right-4 top-4 p-1.5 rounded-full text-orbi-muted hover:text-orbi-ink dark:hover:text-[#F5F1EB] hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark transition-colors"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-4">
              <div
                className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
                  variant === 'danger'
                    ? 'bg-[#FFDAD6] dark:bg-rose-950/50 text-[#93000A] dark:text-rose-300'
                    : 'bg-orbi-primary/12 text-orbi-primary'
                }`}
              >
                {icon || <Trash2 className="w-5 h-5" />}
              </div>

              <div className="flex-1 pt-0.5">
                <h3 className="font-display text-base font-bold text-orbi-ink dark:text-[#F5F1EB]">
                  {title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-orbi-muted dark:text-[#B5ABA1]">
                  {message}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 mt-6 pt-2">
              <Button
                type="button"
                variant="ghost"
                size="md"
                onClick={onClose}
                disabled={isLoading}
              >
                {cancelText}
              </Button>
              <Button
                type="button"
                variant={variant === 'danger' ? 'danger' : 'primary'}
                size="md"
                onClick={onConfirm}
                disabled={isLoading}
                isLoading={isLoading}
              >
                {confirmText}
              </Button>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
