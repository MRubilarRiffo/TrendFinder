import { literal } from 'sequelize';

/**
 * Divide una cadena de búsqueda en tokens seguros neutralizando comodines SQL LIKE.
 *
 * @param {string} str - Cadena de búsqueda cruda.
 * @returns {string[]} Lista de tokens limpios no vacíos.
 */
export const extractSearchTokens = (str) => {
    if (!str || typeof str !== 'string') return [];
    return str
        .replace(/[%_\\]/g, ' ')
        .split(/\s+/)
        .filter((token) => token.length > 0);
};

/**
 * Construye condiciones WHERE y cláusulas ORDER BY de paginación keyset SQL
 * sobre un par `(columnaMétrica, idColumna)` soportando direcciones `next` y `prev`.
 *
 * @param {object} params - Configuración del ordenamiento y cursor decodificado.
 * @param {{ column: string, dir: 'ASC'|'DESC', isIdOnly?: boolean, isNumeric?: boolean }} params.sortSpec - Especificación de columna y dirección base.
 * @param {string} [params.idColumn='"Product"."id"'] - Referencia SQL de la columna de desempate por id.
 * @param {{ value: number|string, id: number, dir: 'next'|'prev' }|null} [params.cursor=null] - Cursor decodificado.
 * @returns {{ cursorSql: string|null, replacements: object, orderSql: string, orderSequelize: Array, isPrev: boolean }}
 */
export const buildKeysetClause = ({ sortSpec, idColumn = '"Product"."id"', cursor = null }) => {
    const isPrev = cursor?.dir === 'prev';
    const flippedDir = sortSpec.dir === 'DESC' ? 'ASC' : 'DESC';
    const activeDir = isPrev ? flippedDir : sortSpec.dir;
    const activeIdDir = isPrev ? 'DESC' : 'ASC';

    const replacements = {};
    let cursorSql = null;

    if (cursor) {
        replacements.cursorId = cursor.id;

        if (sortSpec.isIdOnly) {
            const op = (sortSpec.dir === 'DESC' && !isPrev) || (sortSpec.dir === 'ASC' && isPrev) ? '<' : '>';
            cursorSql = `${idColumn} ${op} :cursorId`;
        } else {
            replacements.cursorValue = sortSpec.isNumeric ? Number(cursor.value) : String(cursor.value);
            const metricOp =
                (sortSpec.dir === 'DESC' && !isPrev) || (sortSpec.dir === 'ASC' && isPrev) ? '<' : '>';
            const tieOp = isPrev ? '<' : '>';
            cursorSql = `(${sortSpec.column} ${metricOp} :cursorValue OR (${sortSpec.column} = :cursorValue AND ${idColumn} ${tieOp} :cursorId))`;
        }
    }

    const orderSql = sortSpec.isIdOnly
        ? `${idColumn} ${activeDir}`
        : `${sortSpec.column} ${activeDir}, ${idColumn} ${activeIdDir}`;

    const orderSequelize = sortSpec.isIdOnly
        ? [['id', activeDir]]
        : [literal(`${sortSpec.column} ${activeDir}`), ['id', activeIdDir]];

    return {
        cursorSql,
        replacements,
        orderSql,
        orderSequelize,
        isPrev
    };
};
