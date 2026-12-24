export function stage(start) {
  const button = document.querySelector('#stage');
  const canvas = button.querySelector('canvas');
  const fallback = () => {
    button.hidden = true;
    document.querySelector('#still').hidden = false;
  };
  canvas.addEventListener('webglcontextlost', fallback);
  start(button, canvas).catch((error) => {
    console.warn(error);
    fallback();
  });
}

export function setPressed(button, open) {
  const label = open ? 'Close the box' : 'Open the box';
  button.setAttribute('aria-pressed', String(open));
  button.setAttribute('aria-label', label.replace('the', 'the noodle'));
  button.querySelector('#hint').textContent = label;
}
