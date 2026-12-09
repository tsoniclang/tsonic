export async function nativeInt32Input(fixture, sourceText, selected, entries = [], otherSources = {},
  libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }]) {
  return integerInput(fixture, sourceText, selected, entries, otherSources, libraries, [["int32", 32]]);
}

export async function nativeIntegerPairInput(fixture, sourceText, entries) {
  return integerInput(fixture, sourceText, true, entries, {}, [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
    [["int32", 32], ["int64", 64]]);
}

async function integerInput(fixture, sourceText, selected, entries, otherSources, libraries, integers) {
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const source = 'import type { int32 as Native } from "native-fixture";\n' + sourceText;
  const root = "/project/node_modules/native-fixture";
  const reference = { package: fixture.packageOf("/semantics"), version: "1", moduleSpecifier: "./plugin.js", exportId: "semantics" };
  const semantics = { moduleSpecifier: "native-fixture", packageName: "native-fixture", packageVersion: "1.0.0",
    capabilities: ["primitive"], exports: integers.map(([name, bits]) => fixture.sdk.sourcePrimitive(name, name, "number", true, bits)) };
  const prepared = analysisInput(fixture, "sdk-minimal", source, entries);
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source, ...otherSources },
    externalEntries: prepared.snapshot.contributions.externalEntries,
    libraries,
    providerPackages: [{ root: "/semantics", name: "semantics" }], semanticModules: selected ? [reference] : [],
    otherPackages: [{ root, name: "native-fixture", modules: { "index.d.ts": ["declaration",
      integers.map(([name]) => `export type ${name} = number;`).join("\n"), true] } }],
    extraFiles: { [root + "/package.json"]: '{"name":"native-fixture","version":"1.0.0","types":"index.d.ts"}' } });
  const extensions = fixture.front.createCheckerExtensions(selected ? [{ reference, outputs: [{ kind: "semantics-module", value: semantics }] }] : []);
  const carrierHolding = [...snapshot.nativeFacts.carrierHolding, { carrier: "int32", holding: "in-place" },
    { carrier: "tuple", holding: "in-place" }].sort((left, right) => left.carrier < right.carrier ? -1 : 1);
  return { ...prepared, extensions,
    snapshot: { ...snapshot, nativeFacts: { ...snapshot.nativeFacts, carrierHolding } } };
}
