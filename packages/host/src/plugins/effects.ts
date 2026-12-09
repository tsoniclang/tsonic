import { readFile, realpath } from "node:fs/promises";
import { findPackageJSON } from "node:module";
import { isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { hostDiagnosticCode } from "../diag/index.js";
import type { Result } from "../diag/contract.js";
import { encodePackageId } from "../ids/index.js";
import type { LoadPackageSourceModule, PackageSourceModule } from "./contract.js";

function refusal(path: string, message: string): Result<never> {
  const rendered = "TSONIC_PACKAGE_SOURCE_INVALID";
  return { kind: "refused", diagnostics: [{ code: { kind: "host", name: hostDiagnosticCode(rendered), rendered },
    severity: "error", source: "plugins", site: { kind: "file", path }, message, arguments: [], related: [], evidence: [], fix: null }] };
}

async function load(packageRoot: string, moduleUrl: string): Promise<Result<PackageSourceModule>> {
  if (!isAbsolute(packageRoot)) return refusal(packageRoot, "A source registration requires an absolute package root.");
  const root = await realpath(packageRoot);
  const manifest = join(root, "package.json");
  const url = new URL(moduleUrl);
  if (url.protocol !== "file:" || url.search !== "" || url.hash !== "")
    return refusal(root, "A source registration requires an unqualified file URL.");
  const path = await realpath(fileURLToPath(url));
  const within = relative(root, path);
  if (!within || within === ".." || within.startsWith(".." + sep) || isAbsolute(within))
    return refusal(path, "The source module does not belong to the selected package.");
  const location = pathToFileURL(path).href;
  if (findPackageJSON(location, location) !== manifest)
    return refusal(path, "The source module does not belong to the selected package.");
  const metadata: unknown = JSON.parse(await readFile(manifest, "utf8"));
  if (typeof metadata !== "object" || metadata === null || !("version" in metadata)
      || typeof metadata.version !== "string" || metadata.version.length === 0)
    return refusal(manifest, "The source package must declare its version.");
  const version = metadata.version;
  const owner = encodePackageId(root.split(sep).join("/"));
  const moduleSpecifier = "./" + within.split(sep).join("/");
  const namespace: Readonly<Record<string, unknown>> = await import(location);
  return { kind: "ok", diagnostics: [], value: { package: owner, instantiate(kind, exportId, factory, ...args) {
    if (kind !== "declaration-provider" && kind !== "compiler-extension" && kind !== "semantics-module")
      return refusal(path, "Unknown source registration kind.");
    if (typeof exportId !== "string" || exportId.length === 0)
      return refusal(path, "A source registration requires a nonempty export name.");
    if (typeof factory !== "function" || namespace[exportId] !== factory)
      return refusal(path, `The loaded source module does not export the requested factory '${exportId}'.`);
    return { kind: "ok", diagnostics: [], value: {
      reference: { package: owner, moduleSpecifier, exportId, version }, value: { kind, value: factory(...args) },
    } };
  } } };
}

export const loadPackageSourceModule: LoadPackageSourceModule = (root, url) => load(root, url)
  .catch((error: unknown) => refusal(root, error instanceof Error ? error.message : "Failed to load a package source module."));
