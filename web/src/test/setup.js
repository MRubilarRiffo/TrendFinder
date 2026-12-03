import '@testing-library/jest-dom/vitest';
import { afterEach, beforeAll, afterAll } from 'vitest';
import { cleanup } from '@testing-library/react';
import axios from 'axios';
import { server } from './server.js';

// Garantizar que Axios use fetch en pruebas para que MSW intercepte limpiamente en jsdom
axios.defaults.adapter = 'fetch';

// Simular APIs del navegador no implementadas en jsdom
if (typeof window !== 'undefined') {
    window.scrollTo = () => {};
    if (window.HTMLElement) {
        window.HTMLElement.prototype.scrollIntoView = function () {};
    }
    if (!window.matchMedia) {
        window.matchMedia = (query) => ({
            matches: false,
            media: query,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false
        });
    }
}

beforeAll(() => server.listen({ onUnhandledRequest: 'warn' }));

afterEach(() => {
    cleanup();
    server.resetHandlers();
});

afterAll(() => server.close());
