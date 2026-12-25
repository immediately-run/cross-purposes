import { navigate } from '@immediately-run/sdk/routing';
import { TinkerableContext } from '@immediately-run/sdk/TinkerableContext';
import { constructOuterUrl } from '@immediately-run/sdk/urlUtils';
import { use, useCallback } from 'react';

/**
 * Where the app is. On immediately.run the host tells us through the context; under
 * `vite dev` the context is empty and the browser's own address is the truth.
 */
export function usePlace(): { path: string; inviteUrl: (code: string) => string; goTo: (code: string) => void } {
  const { outerHref, navigationState } = use(TinkerableContext);
  const path = navigationState?.sandboxPath ?? window.location.pathname;

  const inviteUrl = useCallback(
    (code: string) => {
      const target = `/j/${code}`;
      if (!outerHref || !navigationState) return new URL(target, window.location.href).href;
      // Always the playing view, even when the host has the editor open.
      const state = { ...navigationState, mode: 'present', search: '', hash: '' };
      return constructOuterUrl(outerHref, target, state, false);
    },
    [outerHref, navigationState],
  );

  /** Put a match into the address (the host wants it whole), so that a phone which reloads the page finds it again. */
  const goTo = useCallback(
    (code: string) => {
      try {
        if (navigationState) navigate(inviteUrl(code), { replace: true });
        else window.history.replaceState(null, '', `/j/${code}`);
      } catch {
        // Only the way back after a reload is lost.
      }
    },
    [navigationState, inviteUrl],
  );
  return { path, inviteUrl, goTo };
}
