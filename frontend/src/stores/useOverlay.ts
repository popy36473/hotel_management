import { create } from 'zustand'

export type Overlay = 'menu' | 'about' | 'stayPolicy' | 'privacy' | 'bookingPolicy'

type OverlayState = {
  current: Overlay | null
  open: (overlay: Overlay) => void
  close: () => void
}

export const useOverlay = create<OverlayState>((set) => ({
  current: null,
  open: (current) => set({ current }),
  close: () => set({ current: null }),
}))
