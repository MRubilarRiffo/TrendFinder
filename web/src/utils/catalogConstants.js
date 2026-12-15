/**
 * Opciones de países soportados en el catálogo Dropi para selectores de filtro.
 */
export const COUNTRY_OPTIONS = [
    { value: '', label: 'Todos los países' },
    { value: 'Colombia', label: 'Colombia' },
    { value: 'Chile', label: 'Chile' },
    { value: 'México', label: 'México' },
    { value: 'Panamá', label: 'Panamá' },
    { value: 'Ecuador', label: 'Ecuador' },
    { value: 'Perú', label: 'Perú' },
    { value: 'España', label: 'España' }
];

/**
 * Resuelve el estado visual de `StatusBadge` para la insignia de un vendedor Dropi.
 * @param {string|null|undefined} badge - Insignia del vendedor (`PREMIUM`, `VERIFICADO`, etc.).
 * @returns {'warning'|'info'|'neutral'} Estado semántico para `StatusBadge`.
 */
export const resolveSellerBadgeStatus = (badge) => {
    if (badge === 'PREMIUM') return 'warning';
    if (badge === 'VERIFICADO') return 'info';
    return 'neutral';
};
