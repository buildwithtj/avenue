// For the local preview only: TypeScript without type checks, and SCSS modules with their class names as written.
const ts = require('typescript'); const sass = require('sass-embedded');
module.exports = function (source) {
  if (!/\.scss$/.test(this.resourcePath)) {
    return ts.transpileModule(source, { fileName: this.resourcePath, compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2019, importHelpers: false } }).outputText;
  }
  const r = sass.compile(this.resourcePath, { logger: sass.Logger.silent }); r.loadedUrls.forEach(u => this.addDependency(require('url').fileURLToPath(u)));
  const css = r.css.replace(/:global\(([^)]*)\)/g, '$1').replace(/:global\s/g, '');
  return `const s = document.createElement('style'); s.textContent = ${JSON.stringify(css)}; document.head.appendChild(s); export default new Proxy({}, { get: (t, k) => String(k) });`;
};
