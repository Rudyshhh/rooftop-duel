import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const out = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'dist');
const modules = new Map(), order = [];
const declaration = /^import\s+(\{[^}]+\}|\*\s+as\s+\w+)\s+from\s+['"](\.\/.+?\.js)['"];\s*$/gm;

async function visit(file) {
  if (modules.has(file)) {
    if (!modules.get(file).done) throw new Error('Circular modules are not supported: ' + file);
    return modules.get(file);
  }
  const mod = { file, names: new Set(), done: false };
  modules.set(file, mod);
  const code = await readFile(file, 'utf8');
  const imports = [...code.matchAll(declaration)];
  for (const match of imports) {
    const dep = path.resolve(path.dirname(file), match[2]);
    if (!dep.startsWith(src + path.sep)) throw new Error('Module outside src: ' + match[2]);
    const child = await visit(dep);
    if (match[1].startsWith('{')) {
      for (const item of match[1].slice(1, -1).split(',')) {
        const parts = item.trim().split(/\s+as\s+/);
        if (parts.length > 2 || parts.some(p => !/^\w+$/.test(p))) throw new Error('Unsupported module names: ' + item);
        child.names.add(parts[0]);
      }
    } else {
      for (const name of child.exports) child.names.add(name);
    }
  }
  mod.exports = [...code.matchAll(/^export\s+(?:const|let|var|function|class)\s+(\w+)/gm)].map(m => m[1]);
  mod.code = code.replace(declaration, (_, binding, specifier) => {
    const dep = path.resolve(path.dirname(file), specifier);
    const access = `bundled[${JSON.stringify(path.relative(src, dep).replaceAll('\\', '/'))}]`;
    return binding.startsWith('{')
      ? `const ${binding.replace(/\s+as\s+/g, ': ')} = ${access};`
      : `const ${binding.replace(/^\*\s+as\s+/, '')} = ${access};`;
  }).replace(/^export\s+(?=(?:const|let|var|function|class)\b)/gm, '')
    .replace(/^export\s*\{[^}]+\};\s*$/gm, '');
  if (/\b(?:import|export)\b/.test(mod.code)) throw new Error('Unsupported module syntax in ' + file);
  mod.done = true;
  order.push(mod);
  return mod;
}

await visit(path.join(src, 'main.js'));
const script = `(function() {\n'use strict';\nconst bundled = {};\n${order.map(mod => {
  const name = path.relative(src, mod.file).replaceAll('\\', '/');
  return `bundled[${JSON.stringify(name)}] = (() => {\n${mod.code}\nreturn { ${[...mod.names].join(', ')} };\n})();`;
}).join('\n')}\n})();`.replace(/<\/script/gi, '<\\/script');
const font = (await readFile(path.join(root, 'fonts', 'baloo.woff2'))).toString('base64');
let html = await readFile(path.join(root, 'index.html'), 'utf8');
const fontRef = 'fonts/baloo.woff2', scriptTag = '<script type="module" src="src/main.js"></script>';
if (html.split(fontRef).length !== 2 || html.split(scriptTag).length !== 2) throw new Error('Expected font and script in index.html');
html = html.replace(fontRef, `data:font/woff2;base64,${font}`).replace(scriptTag, () => `<script>\n${script}\n</script>`);
await mkdir(out, { recursive: true });
await writeFile(path.join(out, 'rooftop-duel.html'), html);