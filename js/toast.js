// A single toast message at the bottom of the screen, optionally with one
// action button (for example "Undo").

let hideTimer = null;

export function showToast(message, { actionId, actionLabel, duration = 2500 } = {}) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  if (actionId) {
    const button = document.createElement('button');
    button.id = actionId;
    button.className = 'toast-undo';
    button.type = 'button';
    button.textContent = actionLabel;
    toast.append(' ', button);
  }
  toast.hidden = false;
  clearTimeout(hideTimer);
  if (duration) hideTimer = setTimeout(hideToast, duration);
}

export function hideToast() {
  clearTimeout(hideTimer);
  document.getElementById('toast').hidden = true;
}
