const POSTGRES_POOL_DEFAULTS = {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000
};

const parseDbPort = (rawPort) => {
    if (rawPort === undefined || String(rawPort).trim() === '') {
        return 5432;
    }

    const parsedPort = Number(rawPort);
    if (!Number.isInteger(parsedPort) || parsedPort <= 0 || parsedPort > 65535) {
        throw new Error(`Invalid DB_PORT value: "${rawPort}". Must be a valid TCP port (1-65535).`);
    }

    return parsedPort;
};

/**
 * Carga la configuración de PostgreSQL 19 para sequelize-cli desde process.env (sin dependencias externas).
 * Falla de inmediato si faltan variables DB_* requeridas o si DB_PORT es inválido.
 * @param {NodeJS.ProcessEnv} [env=process.env] Variables de entorno del proceso.
 * @returns {object} Configuración de conexión compatible con sequelize-cli.
 */
const loadSequelizeCliConfig = (env = process.env) => {
    const nodeEnv = env.NODE_ENV || 'development';
    const missing = [];

    for (const key of ['DB_HOST', 'DB_NAME', 'DB_USER']) {
        if (!env[key] || String(env[key]).trim() === '') {
            missing.push(key);
        }
    }
    if (env.DB_PASSWORD === undefined) {
        missing.push('DB_PASSWORD');
    }

    if (missing.length > 0) {
        throw new Error(
            `Missing required PostgreSQL environment variables for NODE_ENV="${nodeEnv}": ${missing.join(', ')}`
        );
    }

    const port = parseDbPort(env.DB_PORT);

    const config = {
        dialect: 'postgres',
        host: env.DB_HOST,
        port,
        database: env.DB_NAME,
        username: env.DB_USER,
        password: env.DB_PASSWORD,
        logging: false,
        pool: { ...POSTGRES_POOL_DEFAULTS }
    };

    if (String(env.DB_SSL).toLowerCase() === 'true') {
        config.dialectOptions = {
            ssl: {
                require: true,
                rejectUnauthorized: false
            }
        };
    }

    return config;
};

const resolvedConfig = loadSequelizeCliConfig();

module.exports = {
    development: resolvedConfig,
    test: resolvedConfig,
    production: resolvedConfig
};
