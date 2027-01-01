import { useLayoutEffect } from 'react';

/** Applies the redesigned palette while a screen is mounted. Set on <html> so sheets, which
 *  render in a portal, match the page that opened them. */
export function useSliceTheme() {
  useLayoutEffect(() => {
    document.documentElement.classList.add('slice-theme');
    return () => document.documentElement.classList.remove('slice-theme');
  }, []);
}
