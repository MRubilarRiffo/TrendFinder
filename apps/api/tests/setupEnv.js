import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootEnvTest = resolve(dirname(fileURLToPath(import.meta.url)), '../../../.env.test');
if (existsSync(rootEnvTest)) {
    process.loadEnvFile(rootEnvTest);
}
