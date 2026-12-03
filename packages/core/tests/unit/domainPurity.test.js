import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const domainRoot = join(__dirname, '../../src/domain');

const collectJsFiles = (dir) => {
    const entries = readdirSync(dir);
    const files = [];
    for (const entry of entries) {
        const fullPath = join(dir, entry);
        if (statSync(fullPath).isDirectory()) {
            files.push(...collectJsFiles(fullPath));
        } else if (entry.endsWith('.js')) {
            files.push(fullPath);
        }
    }
    return files;
};

describe('Domain Purity Guardrail', () => {
    it('contains zero imports of frameworks, I/O, dotenv, or infra in src/domain/', () => {
        const files = collectJsFiles(domainRoot);
        expect(files.length).toBeGreaterThan(0);

        const forbiddenPatterns = [
            /from\s+['"](?:sequelize|express|axios|fs|node:fs|path|node:path|dotenv|pg|pg-hstore|mysql2|sqlite3)['"]/,
            /require\s*\(/,
            /from\s+['"][^'"]*infra/,
            /lockManager/i,
            /bot_state/i,
            /sqlite/i
        ];

        for (const file of files) {
            const content = readFileSync(file, 'utf8');
            for (const pattern of forbiddenPatterns) {
                expect(content, `Forbidden reference ${pattern} in ${file}`).not.toMatch(pattern);
            }
        }
    });

    it('contains zero index.js barrel files in src/domain/', () => {
        const files = collectJsFiles(domainRoot);
        const barrelFiles = files.filter((file) => basename(file) === 'index.js');
        expect(barrelFiles).toEqual([]);
    });
});
