/**
 * Copy from a tap. The old command goes first on purpose: inside the platform's sandboxed
 * frame the modern clipboard call can wait for ever on a question nobody is shown.
 */
export function copyText(field: HTMLInputElement): boolean {
  field.focus();
  field.setSelectionRange(0, field.value.length);
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  }
}
