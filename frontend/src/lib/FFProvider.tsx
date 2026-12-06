import type { ReactNode } from 'react';
import { FFContext, useFFState } from './store';

export default function FFProvider({ children }: { children: ReactNode }) {
  const value = useFFState();
  return <FFContext.Provider value={value}>{children}</FFContext.Provider>;
}
