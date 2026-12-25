import { TinkerableContext } from '@immediately-run/sdk/TinkerableContext';
import { constructOuterUrl } from '@immediately-run/sdk/urlUtils';
import { use, useCallback } from 'react';

/**
 * Where the app is. On immediately.run the host tells us through the context; under
 * `vite dev` the context is empty and the browser's own address is the truth.
 */
export function usePlace(): { path: string; inviteUrl: (code: string) => string } {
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
  return { path, inviteUrl };
}
