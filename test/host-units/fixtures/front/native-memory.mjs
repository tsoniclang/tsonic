import { analysisInput } from "./analysis-input.mjs";

export function installedMemoryInput(fixture, source, entries, permission = null) {
  const name = "native-memory";
  const root = `/project/node_modules/${name}`;
  const registration = { package: fixture.packageOf("/semantics"), version: "1", moduleSpecifier: "./plugin.js", exportId: "memory" };
  const declarations = `export interface Ptr<T> { readonly marker:T }
    export declare function address<T>(storage:T):Ptr<T>;
    export declare function load<T>(pointer:Ptr<T>):T;
    export declare function store<T>(pointer:Ptr<T>, value:T):void;`;
  const base = analysisInput(fixture, "sdk-minimal", source, entries);
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
    externalEntries: base.snapshot.contributions.externalEntries,
    providerPackages: [{ root: "/semantics", name: "semantics" }, ...(permission === null ? [] : [permission.package])],
    declarationProviders: permission === null ? [] : [permission.registration],
    otherPackages: [{ root, name, modules: { "index.d.ts": ["declaration", declarations, true] } }],
    extraFiles: { [root + "/package.json"]: JSON.stringify({ name, version: "1.0.0", types: "index.d.ts" }) },
    semanticModules: [registration] });
  const manifest = { moduleSpecifier: name, packageName: name, packageVersion: "1.0.0", capabilities: ["type-marker", "call-marker"],
    exports: [{ kind: "type-marker", exportName: "Ptr", marker: "pointer" },
      { kind: "call-marker", exportName: "address", marker: "address-of" },
      { kind: "call-marker", exportName: "load", marker: "load" }, { kind: "call-marker", exportName: "store", marker: "store" }] };
  return { ...base, snapshot: permission === null ? snapshot : { ...snapshot,
    contributions: { ...snapshot.contributions, safetyProviders: [permission.role] } }, extensions: fixture.front.createCheckerExtensions([
    { reference: registration, outputs: [{ kind: "semantics-module", value: manifest }] },
    ...(permission === null ? [] : [{ reference: permission.registration, outputs: [{ kind: "declaration-provider", value: permission.provider }] }]),
  ]) };
}

export function installedUnsafeMarker(fixture) {
  const root = "/permissions";
  const packageName = "permissions";
  const moduleSpecifier = "native:permissions";
  const providerModuleId = "source-permissions";
  const identity = { id: "test.permissions", version: "1.0.0",
    extensionContractVersion: fixture.sdk.TstsSourceProviderContractVersion,
    diagnosticRange: { start: 9910700, end: 9910799 } };
  const operand = { kind: "type-parameter", name: "T" };
  const provider = { identity, declarationMaterialization: "complete",
    ownsModule: requested => ({ kind: requested === moduleSpecifier ? "owned" : "unowned" }),
    resolveModule: () => ({ kind: "virtual", moduleSpecifier, virtualFileName: root + "/entry.d.ts", providerModuleId }),
    getDeclarationModel: () => ({ moduleSpecifier, providerModuleId,
      exports: [{ id: "grant", name: "grant", kind: "function", signatures: [
        { id: "block", parameters: [], returnType: { kind: "void" } },
        { id: "operand", typeParameters: [{ name: "T" }], parameters: [{ name: "value", type: operand, passingMode: "by-value" }], returnType: operand },
      ] }] }),
  };
  const role = { providerId: identity.id, providerVersion: identity.version, providerModuleId,
    names: { moduleSpecifier, unsafeContextExport: "grant", safetyExport: "safety",
      safetyBuilderExport: "SafetyBuilder", safetyMemberBuilderExport: "SafetyMemberBuilder" } };
  return { package: { root, name: packageName }, provider, role,
    registration: { package: fixture.packageOf(root), moduleSpecifier: "./plugin.js", exportId: "source", version: "1" } };
}
