import { useEffect, useId, useRef, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AppShellContext } from './AppShellContext.js';
import Header from './Header.jsx';
import Sidebar from './Sidebar.jsx';
import styles from './AppShell.module.css';

/**
 * Marco administrativo Soft-UI compuesto por Sidebar fija, Header superior y área principal desplazable.
 * Mantiene barra lateral y cabecera montadas de forma persistente entre rutas sin saltos de layout.
 * @param {object} props
 * @param {import('react').ReactNode} [props.title] - Título inicial mostrado en la cabecera.
 * @param {import('react').ReactNode} [props.subtitle] - Subtítulo inicial mostrado en la cabecera.
 * @param {import('react').ReactNode} [props.headerActions] - Acciones opcionales en la derecha de la cabecera.
 * @param {import('react').ReactNode} [props.children] - Contenido explícito cuando se usa fuera de rutas anidadas.
 */
function AppShell({ title, subtitle, headerActions, children }) {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [headerMeta, setHeaderMeta] = useState(null);
    const sidebarId = useId();
    const mainRef = useRef(null);

    useEffect(() => {
        if (!isSidebarOpen) {
            return undefined;
        }

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                setIsSidebarOpen(false);
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isSidebarOpen]);

    const scrollMainToTop = () => {
        const container = mainRef.current;
        if (container && typeof container.scrollTo === 'function') {
            container.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    const scrollMainToSection = (sectionId) => {
        if (!sectionId || typeof document === 'undefined') return;
        const container = mainRef.current;
        const target = document.getElementById(sectionId);
        if (!target) return;

        if (container && typeof container.scrollTo === 'function') {
            const offsetTop =
                target.getBoundingClientRect().top -
                container.getBoundingClientRect().top +
                container.scrollTop -
                16;
            container.scrollTo({ top: Math.max(0, offsetTop), behavior: 'smooth' });
            return;
        }

        target.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    };

    const resolvedTitle = headerMeta?.title ?? title;
    const resolvedSubtitle = headerMeta?.subtitle ?? subtitle;
    const resolvedActions = headerMeta?.headerActions ?? headerActions;

    return (
        <AppShellContext value={{ setHeaderMeta, scrollMainToTop, scrollMainToSection }}>
            <div className={styles.shell}>
                <Sidebar id={sidebarId} isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

                <div className={styles.mainColumn}>
                    <Header
                        title={resolvedTitle}
                        subtitle={resolvedSubtitle}
                        actions={resolvedActions}
                        isMenuOpen={isSidebarOpen}
                        sidebarId={sidebarId}
                        onOpenMenu={() => setIsSidebarOpen(true)}
                    />
                    <main ref={mainRef} className={styles.main}>
                        {children ?? <Outlet />}
                    </main>
                </div>
            </div>
        </AppShellContext>
    );
}

export default AppShell;
