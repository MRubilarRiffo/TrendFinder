import { getFinancialDefaults } from '@trendfinder/core/domain/useCases/getFinancialDefaults.js';

/**
 * Crea el controlador HTTP para los endpoints de configuración (/api/config).
 *
 * @returns {{ getFinancialDefaultsConfig: Function }} Controladores Express de configuración.
 */
export const createConfigController = () => {
    const getFinancialDefaultsConfig = (_req, res, next) => {
        try {
            const data = getFinancialDefaults();
            return res.status(200).json({
                success: true,
                data
            });
        } catch (error) {
            return next(error);
        }
    };

    return { getFinancialDefaultsConfig };
};
