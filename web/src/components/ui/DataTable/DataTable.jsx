import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import CustomButton from '../CustomButton/CustomButton.jsx';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader.jsx';
import styles from './DataTable.module.css';

/**
 * Componente tabular universal Soft-UI con cabecera de tarjeta, esqueleto de carga y paginación.
 * @param {object} props
 * @param {import('react').ReactNode} [props.title] - Título principal de la tarjeta tabular.
 * @param {import('react').ReactNode} [props.subtitle] - Descripción secundaria bajo el título.
 * @param {import('react').ReactNode} [props.actions] - Controles o filtros alineados a la derecha.
 * @param {Array<{key: string, header: import('react').ReactNode, render?: (item: any, index: number) => import('react').ReactNode, className?: string, headerClassName?: string}>} props.columns - Definición de columnas.
 * @param {Array<any>} [props.data=[]] - Colección de filas a renderizar.
 * @param {(item: any, index: number) => string|number} [props.getRowKey] - Extractor de clave única estable por fila.
 * @param {(item: any, index: number) => void} [props.onRowClick] - Manejador opcional al pulsar una fila.
 * @param {{prevDisabled?: boolean, nextDisabled?: boolean, onPrev?: () => void, onNext?: () => void, info?: import('react').ReactNode}} [props.pagination] - Estado y callbacks de paginación.
 * @param {boolean} [props.loading=false] - Muestra el marcador de carga cuando es verdadero.
 * @param {string} [props.emptyMessage='No se encontraron resultados.'] - Mensaje cuando no hay filas.
 * @param {import('react').ReactNode} [props.emptyState] - Nodo personalizado para estado vacío.
 * @param {string} [props.ariaLabel] - Etiqueta accesible de la región desplazable de la tabla.
 * @param {string} [props.className]
 */
function DataTable({
    title,
    subtitle,
    actions,
    columns = [],
    data = [],
    getRowKey,
    onRowClick,
    pagination,
    loading = false,
    emptyMessage = 'No se encontraron resultados.',
    emptyState,
    ariaLabel,
    className = ''
}) {
    const hasHeader = Boolean(title || subtitle || actions);
    const scrollAriaLabel = ariaLabel ?? (typeof title === 'string' ? title : 'Tabla de datos');
    const cardClasses = [styles.card, className].filter(Boolean).join(' ');

    const resolveRowKey = (item, index) => {
        if (getRowKey) {
            return getRowKey(item, index);
        }
        return item?.productId ?? item?.id ?? index;
    };

    const handleRowKeyDown = (event, item, index) => {
        if (!onRowClick) {
            return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onRowClick(item, index);
        }
    };

    return (
        <section className={cardClasses}>
            {hasHeader && (
                <div className={styles.header}>
                    <div className={styles.titleBlock}>
                        {title && <h2 className={styles.title}>{title}</h2>}
                        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
                    </div>
                    {actions && <div className={styles.actions}>{actions}</div>}
                </div>
            )}

            <div className={styles.body}>
                {loading ? (
                    <SkeletonLoader variant="table" count={5} ariaLabel="Cargando datos de la tabla..." />
                ) : data.length === 0 ? (
                    <div className={styles.emptyState}>{emptyState ?? <p>{emptyMessage}</p>}</div>
                ) : (
                    <div className={styles.tableScroll} tabIndex={0} aria-label={scrollAriaLabel}>
                        <table className={styles.table}>
                            <thead>
                                <tr>
                                    {columns.map((column) => (
                                        <th
                                            key={column.key}
                                            scope="col"
                                            className={[styles.th, column.headerClassName]
                                                .filter(Boolean)
                                                .join(' ')}
                                        >
                                            {column.header}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {data.map((item, rowIndex) => {
                                    const rowClasses = [styles.tr, onRowClick ? styles.clickableRow : '']
                                        .filter(Boolean)
                                        .join(' ');

                                    return (
                                        <tr
                                            key={resolveRowKey(item, rowIndex)}
                                            className={rowClasses}
                                            onClick={
                                                onRowClick ? () => onRowClick(item, rowIndex) : undefined
                                            }
                                            tabIndex={onRowClick ? 0 : undefined}
                                            onKeyDown={
                                                onRowClick
                                                    ? (event) => handleRowKeyDown(event, item, rowIndex)
                                                    : undefined
                                            }
                                        >
                                            {columns.map((column) => (
                                                <td
                                                    key={column.key}
                                                    className={[styles.td, column.className]
                                                        .filter(Boolean)
                                                        .join(' ')}
                                                >
                                                    {column.render
                                                        ? column.render(item, rowIndex)
                                                        : item?.[column.key]}
                                                </td>
                                            ))}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {pagination && (
                <div className={styles.footer}>
                    <span className={styles.paginationInfo}>{pagination.info ?? ''}</span>
                    <div className={styles.paginationControls}>
                        <CustomButton
                            variant="secondary"
                            size="sm"
                            disabled={pagination.prevDisabled}
                            onClick={pagination.onPrev}
                        >
                            <FiChevronLeft aria-hidden="true" />
                            Anterior
                        </CustomButton>
                        <CustomButton
                            variant="secondary"
                            size="sm"
                            disabled={pagination.nextDisabled}
                            onClick={pagination.onNext}
                        >
                            Siguiente
                            <FiChevronRight aria-hidden="true" />
                        </CustomButton>
                    </div>
                </div>
            )}
        </section>
    );
}

export default DataTable;
