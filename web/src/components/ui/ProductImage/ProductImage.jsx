import { useState } from 'react';
import { FiImage } from 'react-icons/fi';
import styles from './ProductImage.module.css';

const SIZE_CLASSES = {
    sm: styles.sizeSm,
    md: styles.sizeMd,
    lg: styles.sizeLg
};

/**
 * Imagen de producto Soft-UI con respaldo automático en CSS e icono lineal cuando la URL falta o falla.
 * @param {object} props
 * @param {string|null|undefined} props.src - URL de la imagen del producto.
 * @param {string} [props.alt='Producto'] - Texto alternativo accesible para imagen y placeholder.
 * @param {'sm'|'md'|'lg'} [props.size='md'] - Escala visual del placeholder (`sm` omite etiqueta de texto).
 * @param {string} [props.className=''] - Clases CSS adicionales aplicadas al contenedor o imagen.
 * @param {'lazy'|'eager'} [props.loading='lazy'] - Estrategia de carga nativa del navegador.
 * @param {import('react').Ref<HTMLImageElement|HTMLDivElement>} [props.ref] - Referencia nativa de React 19.
 */
function ProductImage({
    src,
    alt = 'Producto',
    size = 'md',
    className = '',
    loading = 'lazy',
    ref,
    ...props
}) {
    const [failedSrc, setFailedSrc] = useState(null);
    const normalizedSrc = typeof src === 'string' ? src.trim() : '';
    const hasError = !normalizedSrc || failedSrc === normalizedSrc;

    if (hasError) {
        const placeholderClasses = [styles.placeholder, SIZE_CLASSES[size] || styles.sizeMd, className]
            .filter(Boolean)
            .join(' ');

        return (
            <div ref={ref} role="img" aria-label={alt} className={placeholderClasses} {...props}>
                <FiImage className={styles.icon} aria-hidden="true" />
                {size !== 'sm' && <span className={styles.label}>Sin imagen</span>}
            </div>
        );
    }

    const imageClasses = [styles.image, className].filter(Boolean).join(' ');

    return (
        <img
            ref={ref}
            src={normalizedSrc}
            alt={alt}
            loading={loading}
            className={imageClasses}
            onError={() => setFailedSrc(normalizedSrc)}
            {...props}
        />
    );
}

export default ProductImage;
