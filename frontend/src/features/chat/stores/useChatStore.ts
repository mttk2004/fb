import { create } from 'zustand';

export interface ChatTarget {
  userId: string;
  fullName: string;
  avatarUrl?: string | null;
}

interface ChatStore {
  activeTarget: ChatTarget | null;
  isOpen: boolean;
  openChat: (target: ChatTarget) => void;
  closeChat: () => void;
  toggleChat: () => void;
}

export const useChatStore = create<ChatStore>((set) => ({
  activeTarget: null,
  isOpen: false,
  openChat: (target) => set({ activeTarget: target, isOpen: true }),
  closeChat: () => set({ activeTarget: null, isOpen: false }),
  toggleChat: () => set((state) => ({ isOpen: !state.isOpen })),
}));
