import {homedir} from 'node:os';
import {join, isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';

const bundled = join(homedir(), '.cache', 'codex-runtimes', 'codex-primary-runtime',
  'dependencies', 'node', 'node_modules', 'playwright', 'index.mjs');
const modulePath = process.env.PLAYWRIGHT_MODULE;
const moduleId = modulePath && isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath;
export const {chromium} = await (moduleId ? import(moduleId) :
  import('playwright').catch(() => import(pathToFileURL(bundled).href)));
