import { readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const path = new URL('../dist/sw.js', import.meta.url);
const source = await readFile(path, 'utf8');
if (!source.includes('__MADRASAQU_BUILD_ID__')) throw new Error('Service worker build marker missing');
await writeFile(path, source.replace('__MADRASAQU_BUILD_ID__', randomUUID()), 'utf8');
