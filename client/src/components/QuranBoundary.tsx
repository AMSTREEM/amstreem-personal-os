import type { ReactNode } from 'react';
import './quran-boundary.css';

/** Route boundary for the frozen Qur’an reader. Reader source and styles stay untouched. */
export function QuranBoundary({ children }: { children: ReactNode }) {
  return <section className="quran-route-boundary" data-quran-boundary="frozen">{children}</section>;
}
