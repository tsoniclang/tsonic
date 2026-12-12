import { readFile, realpath } from "node:fs/promises";
import { findPackageJSON } from "node:module";
import { isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { hostDiagnosticCode } from "../diag/index.js";
import type { Result } from "../diag/contract.js";
import { encodePackageId } from "../ids/index.js";
import type { LoadPackagePlugin, LoadPackageSourceModule, PackagePluginInstance, PackageSourceModule, PluginLoadRequest } from "./contract.js";

function refusal(path: string, message: string): Result<never> {
  const rendered = "TSONIC_PACKAGE_SOURCE_INVALID";
  return { kind: "refused", diagnostics: [{ code: { kind: "host", name: hostDiagnosticCode(rendered), rendered },
    severity: "error", source: "plugins", site: { kind: "file", path }, message, arguments: [], related: [], evidence: [], fix: null }] };
}

async function locate(packageRoot: string, moduleUrl: string, plugin: PluginLoadRequest | null) {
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
  if (plugin !== null && (owner !== plugin.package || !("name" in metadata) || metadata.name !== plugin.packageName))
    return refusal(manifest, "The installed plugin does not belong to the selected package.");
  const moduleSpecifier = "./" + within.split(sep).join("/");
  return { kind: "ok", diagnostics: [], value: { owner, version, moduleSpecifier, location, path } } satisfies Result<object>;
}

async function load(packageRoot: string, moduleUrl: string): Promise<Result<PackageSourceModule>> {
  const located = await locate(packageRoot, moduleUrl, null);
  if (located.kind === "refused") return located;
  const { owner, version, moduleSpecifier, location, path } = located.value;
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

function identifiedPlugin(value: unknown): value is PackagePluginInstance["plugin"] {
  return typeof value === "object" && value !== null && "kind" in value && (value.kind === "target" || value.kind === "target-capability")
    && "id" in value && typeof value.id === "string" && value.id.length > 0
    && "targetId" in value && typeof value.targetId === "string" && value.targetId.length > 0;
}

async function openPlugin(request: PluginLoadRequest): Promise<Result<PackagePluginInstance>> {
  const path = request.entry;
  if (!isAbsolute(path)) return refusal(path, "A selected plugin requires its resolved absolute entry.");
  const located = await locate(request.packageRoot, pathToFileURL(path).href, request);
  if (located.kind === "refused") return located;
  const { owner, version, moduleSpecifier, location } = located.value;
  const namespace: Readonly<Record<string, unknown>> = await import(location);
  const factory = namespace.createTsonicPlugin;
  if (typeof factory !== "function") return refusal(path, "The selected plugin entry does not export createTsonicPlugin.");
  const plugin: unknown = factory();
  if (!identifiedPlugin(plugin)) return refusal(path, "The selected plugin factory did not return a target or capability identity.");
  return { kind: "ok", diagnostics: [], value: {
    reference: { package: owner, moduleSpecifier, version, exportId: "createTsonicPlugin" }, plugin,
  } };
}

export const loadPackagePlugin: LoadPackagePlugin = request => openPlugin(request)
  .catch((error: unknown) => refusal(request.entry, error instanceof Error ? error.message : "Failed to open the selected plugin."));
