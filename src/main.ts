import './styles/main.css';
import { mountApp } from './render/app';

const root = document.getElementById('app');

if (!root) {
  throw new Error('BLOCKTRO boot error: #app container not found.');
}

let cleanup: (() => void) | undefined;

void mountApp(root).then((dispose) => {
  cleanup = dispose;
});

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    cleanup?.();
  });
}
