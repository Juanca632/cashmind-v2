import { createContext, use, useState, type ReactNode } from 'react';

/** What the sheet has to know of the form inside it before it closes. */
export interface Guard {
  /** While it is saving, it cannot close. */
  setBusy: (busy: boolean) => void;
  isBusy: () => boolean;
  /** With something written and not saved, it asks first. */
  setDirty: (dirty: boolean) => void;
  isDirty: () => boolean;
}

function createGuard(): Guard {
  let busy = false;
  let dirty = false;
  return {
    setBusy: (now) => void (busy = now),
    isBusy: () => busy,
    setDirty: (now) => void (dirty = now),
    isDirty: () => dirty,
  };
}

const GuardContext = createContext<Guard | null>(null);

/** Around every screen, so that a form reaches the guard from outside its own sheet. */
export function SheetGuard({ children }: { children: ReactNode }) {
  const [guard] = useState(createGuard);
  return <GuardContext value={guard}>{children}</GuardContext>;
}

export const useSheetGuard = () => use(GuardContext);

/** For the fields of a form: call it when I change something. */
export function useMarkDirty(): () => void {
  const guard = useSheetGuard();
  return () => guard?.setDirty(true);
}
