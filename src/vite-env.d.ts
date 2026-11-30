/// <reference types="vite/client" />

import type { VeltAPI } from '../shared/types';

declare global {
  interface Window {
    velt: VeltAPI;
  }
}
