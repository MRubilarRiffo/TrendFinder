/**
 * Construye una proyección SQL de PostgreSQL para extraer únicamente la primera imagen
 * de una lista separada por comas, devolviendo null cuando queda vacía tras recortar espacios.
 *
 * @param {import('sequelize').Sequelize} sequelize - Instancia de Sequelize.
 * @param {string} [tableAlias='Product'] - Alias de la tabla en la consulta SQL.
 * @returns {[import('sequelize').Literal, string]} Tupla de atributo calculado para Sequelize.
 */
export const primaryImageAttribute = (sequelize, tableAlias = 'Product') => [
    sequelize.literal(`NULLIF(BTRIM(SPLIT_PART("${tableAlias}"."image", ',', 1)), '')`),
    'image'
];
