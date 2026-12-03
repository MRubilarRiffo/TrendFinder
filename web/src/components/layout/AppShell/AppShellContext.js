import { createContext, use, useEffect } from 'react';

const noop = () => {};

/**
 * Contexto del marco AppShell para sincronizar título de cabecera y desplazamiento interno del contenedor principal.
 */
export const AppShellContext = createContext({
    setHeaderMeta: noop,
    scrollMainToTop: noop,
    scrollMainToSection: noop
});

/**
 * Hook para obtener las utilidades de navegación interna y cabecera de AppShell.
 * @returns {{ setHeaderMeta: Function, scrollMainToTop: Function, scrollMainToSection: Function }}
 */
export function useAppShell() {
    return use(AppShellContext);
}

/**
 * Sincroniza el título, subtítulo y acciones opcionales de la cabecera mientras la vista está montada.
 * @param {object} meta - Metadatos visibles de la cabecera.
 * @param {import('react').ReactNode} [meta.title] - Título principal en la cabecera.
 * @param {import('react').ReactNode} [meta.subtitle] - Subtítulo contextual en la cabecera.
 * @param {import('react').ReactNode} [meta.headerActions] - Acciones opcionales en la barra superior.
 */
export function useAppShellHeader({ title, subtitle, headerActions = null }) {
    const { setHeaderMeta } = use(AppShellContext);

    useEffect(() => {
        setHeaderMeta({ title, subtitle, headerActions });
    }, [title, subtitle, headerActions, setHeaderMeta]);
}
