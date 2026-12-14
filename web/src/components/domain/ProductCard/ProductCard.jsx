import { Link } from 'react-router-dom';
import { FiCreditCard, FiEye, FiMapPin, FiTruck } from 'react-icons/fi';
import ProductImage from '../../ui/ProductImage/ProductImage.jsx';
import StatusBadge from '../../ui/StatusBadge/StatusBadge.jsx';
import styles from './ProductCard.module.css';

/**
 * Tarjeta Soft-UI reutilizable para mostrar productos en variantes compacta (catálogo) o detallada (búsqueda con márgenes).
 * @param {object} props
 * @param {object} props.product - Datos del producto a renderizar.
 * @param {'compact'|'detailed'} [props.variant='compact'] - Nivel de detalle visual de la tarjeta.
 * @param {string} [props.className=''] - Clases CSS adicionales aplicadas al enlace contenedor.
 */
function ProductCard({ product, variant = 'compact', className = '' }) {
    const stockQty = Number(product?.stock) || 0;
    const isOutOfStock = stockQty === 0;
    const isLowStock = stockQty > 0 && stockQty <= 50;
    const stockStatus = isOutOfStock ? 'error' : isLowStock ? 'warning' : 'success';
    const categories = Array.isArray(product?.categories) ? product.categories.slice(0, 2) : [];

    const cardClasses = [
        styles.card,
        variant === 'detailed' ? styles.detailedCard : styles.compactCard,
        className
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <Link to={`/product/${product.productId}`} className={cardClasses}>
            <div className={styles.imageWrapper}>
                <ProductImage
                    src={product.image}
                    alt={product.name || 'Producto'}
                    size="md"
                    className={styles.image}
                />
            </div>

            <div className={styles.body}>
                <h3
                    className={variant === 'detailed' ? styles.detailedTitle : styles.compactTitle}
                    title={product.name}
                >
                    {product.name || 'Producto Sin Nombre'}
                </h3>

                <div className={styles.tagsRow}>
                    {product.country && (
                        <StatusBadge
                            status="neutral"
                            icon={variant === 'detailed' ? <FiMapPin aria-hidden="true" /> : undefined}
                            label={product.country}
                        />
                    )}
                    {variant === 'detailed' ? (
                        <StatusBadge
                            status={stockStatus}
                            label={isOutOfStock ? 'Sin stock' : `Stock: ${stockQty}`}
                        />
                    ) : (
                        product.stock !== undefined &&
                        product.stock !== null && (
                            <StatusBadge
                                status={stockStatus}
                                label={isOutOfStock ? 'Sin stock' : `Stock: ${stockQty}`}
                            />
                        )
                    )}
                    {variant === 'compact' &&
                        categories.map((category) => (
                            <StatusBadge key={category} status="info" label={category} />
                        ))}
                </div>

                {variant === 'detailed' ? (
                    <>
                        <div className={styles.financialBlock}>
                            <div className={styles.financialRow}>
                                <span className={styles.financialLabel}>Costo:</span>
                                <span className={styles.financialVal}>{product.price}</span>
                            </div>
                            <div className={styles.financialRow}>
                                <span className={styles.financialLabel}>
                                    <FiTruck aria-hidden="true" /> Sug. COD:
                                </span>
                                <span className={styles.financialVal}>{product.suggestedPriceCod}</span>
                            </div>
                            <div className={styles.financialRow}>
                                <span className={styles.financialLabel}>Ganancia COD:</span>
                                <span className={styles.profitVal}>+{product.unitProfitCod}</span>
                            </div>
                            <div className={styles.financialRow}>
                                <span className={styles.financialLabel}>
                                    <FiCreditCard aria-hidden="true" /> Anticipado:
                                </span>
                                <span className={styles.financialVal}>{product.suggestedPricePrepaid}</span>
                            </div>
                            <div className={styles.financialRow}>
                                <span className={styles.financialLabel}>Ganancia Ant.:</span>
                                <span className={styles.profitVal}>+{product.unitProfitPrepaid}</span>
                            </div>
                        </div>

                        <div className={styles.cardAction}>
                            <FiEye aria-hidden="true" /> Ver Análisis y Métricas
                        </div>
                    </>
                ) : (
                    <div className={styles.compactFooter}>
                        <p className={styles.compactPrice}>{product.price}</p>
                    </div>
                )}
            </div>
        </Link>
    );
}

export default ProductCard;
