// The entry immediately.run runs (`main` in package.json). `boot` with children hands every
// path of the app to <App />, which is what makes invite links (`/j/<code>`) resolve.
// `vite dev` uses main.tsx instead: `boot` needs the platform around it.
import { boot } from '@immediately-run/sdk/boot';
import { onFormFactorChange } from '@immediately-run/sdk/formFactor';
import App from './App.tsx';

// The platform's button covers part of the top-right corner. The host sends its size with the
// form factor; the SDK's type does not name the field yet.
onFormFactorChange((formFactor) => {
  const { insets } = formFactor as { insets?: { top?: number; right?: number } };
  const { style } = document.documentElement;
  style.setProperty('--chrome-inset-top', `${insets?.top ?? 0}px`);
  style.setProperty('--chrome-inset-right', `${insets?.right ?? 0}px`);
});

boot({ children: <App /> });
