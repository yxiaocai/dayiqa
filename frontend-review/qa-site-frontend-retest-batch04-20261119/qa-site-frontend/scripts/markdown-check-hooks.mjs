import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");
const srcRoot = path.join(root, "src");

function resolveAliased(rel) {
  const base = path.join(srcRoot, rel);
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.mjs`, path.join(base, "index.ts")];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return pathToFileURL(candidate).href;
      }
    } catch {
      // ignore
    }
  }
  return pathToFileURL(base).href;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    return { shortCircuit: true, url: resolveAliased(specifier.slice(2)) };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  const pathname = url.split("?")[0];
  if (pathname.endsWith(".css")) {
    return { format: "module", shortCircuit: true, source: "export default {};" };
  }
  if (pathname.endsWith(".json")) {
    const file = fileURLToPath(pathname);
    const json = JSON.parse(fs.readFileSync(file, "utf8"));
    return {
      format: "module",
      shortCircuit: true,
      source: `const data = ${JSON.stringify(json)};\nexport default data;\nexport const version = data.version;\n`,
    };
  }
  if (pathname.endsWith(".ts") || pathname.endsWith(".tsx")) {
    const file = fileURLToPath(pathname);
    const input = fs.readFileSync(file, "utf8");
    const result = ts.transpileModule(input, {
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        allowImportingTsExtensions: true,
      },
      fileName: file,
    });
    return { format: "module", shortCircuit: true, source: result.outputText };
  }
  return nextLoad(url, context);
}
