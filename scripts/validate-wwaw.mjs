import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const errors = [];

function assert(condition, message) {
  if (!condition) {
    errors.push(message);
  }
}

async function readJson(relPath) {
  const fullPath = path.join(ROOT, relPath);
  const raw = await readFile(fullPath, 'utf8');
  return JSON.parse(raw);
}

async function walkFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFiles(full)));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

const manifest = await readJson('public/agent-manifest.json');
assert(manifest.manifest_version === '0.3', 'agent-manifest.json must declare manifest_version "0.3"');
assert(typeof manifest.site_name === 'string' && manifest.site_name.length > 0, 'site_name is required');
assert(manifest.require_user_consent === true, 'require_user_consent must be true');
assert(manifest.forward_visitor_credentials === false, 'forward_visitor_credentials must be false');
assert(Array.isArray(manifest.networks) && manifest.networks.length > 0, 'networks array must be non-empty');

for (const net of manifest.networks ?? []) {
  assert(typeof net.name === 'string' && net.name.length > 0, 'network.name is required');
  assert(typeof net.front_man === 'string' && net.front_man.length > 0, 'network.front_man is required');
  assert(typeof net.hocon === 'string' && net.hocon.length > 0, 'network.hocon path is required');

  const networkDef = await readJson(path.join('public', net.hocon));
  assert(Array.isArray(networkDef.tools) && networkDef.tools.length > 0, `${net.hocon} must define tools[]`);
  const frontMan = networkDef.tools.find((t) => t.name === net.front_man);
  assert(Boolean(frontMan), `front_man "${net.front_man}" not found in ${net.hocon} tools[]`);
}

const headers = await readFile(path.join(ROOT, 'public/_headers'), 'utf8');
assert(headers.includes('Access-Control-Allow-Origin: *'), 'public/_headers must allow CORS for WWAW manifests');

const secretPatterns = [
  /AIza[0-9A-Za-z_-]{20,}/,
  /sk-[0-9A-Za-z_-]{20,}/,
  /ghp_[0-9A-Za-z]{20,}/,
];
const hygieneTargets = ['public', 'src'];
for (const target of hygieneTargets) {
  const fullTarget = path.join(ROOT, target);
  try {
    const info = await stat(fullTarget);
    if (!info.isDirectory()) continue;
  } catch {
    continue;
  }
  const files = await walkFiles(fullTarget);
  for (const file of files) {
    const ext = path.extname(file);
    if (!['.ts', '.tsx', '.js', '.mjs', '.json', '.css', '.html', '.svg'].includes(ext)) continue;
    const content = await readFile(file, 'utf8');
    const rel = path.relative(ROOT, file);
    for (const pattern of secretPatterns) {
      assert(!pattern.test(content), `Potential secret detected in ${rel}`);
    }
    if (target === 'src') {
      assert(!content.includes('console.log('), `console.log() is forbidden in ${rel}`);
      assert(!content.includes('dangerouslySetInnerHTML'), `dangerouslySetInnerHTML is forbidden in ${rel}`);
    }
  }
}

if (errors.length > 0) {
  process.stderr.write(`WWAW validation failed (${errors.length} issue(s)):\n`);
  for (const err of errors) {
    process.stderr.write(`- ${err}\n`);
  }
  process.exit(1);
}

process.stdout.write('WWAW validation passed: manifest, network graph, CORS headers, and hygiene checks are green.\n');
