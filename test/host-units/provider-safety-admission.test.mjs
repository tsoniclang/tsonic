import assert from "node:assert/strict";
import { test } from "node:test";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { encodeKey } from "../../packages/host/dist/ids/index.js";
import { nativeFactsKey } from "../../packages/host/dist/ir-types/index.js";
import { libraryExportKey, verifyAuthoredSummaries, verifyLibraries } from "../../packages/host/dist/libraries/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";

const source = `import { certify } from "native:safety";
import { certify as peer } from "native:peer";
export function guarded(flag: boolean): boolean {
  if (certify(flag)) return peer(flag);
  return flag;
}`;

const zeroInputCallback = { parameterIndex: 0, timing: "synchronous", rejection: null, inputs: [] };

function installedProviders(fixture, claimedEffects, { claim = "boolean" } = {}) {
  const registrations = ["safety", "peer"].map((name, position) => {
    const root = `/provider-${name}`;
    const specifier = `native:${name}`;
    const packageName = `provider-${name}`;
    const packageId = fixture.packageOf(root);
    const identity = { id: `writer.${name}`, version: "1.0.0",
      extensionContractVersion: fixture.sdk.TstsSourceProviderContractVersion,
      diagnosticRange: { start: 9910000 + position * 100, end: 9910099 + position * 100 } };
    const module = { providerId: identity.id, providerVersion: identity.version, packageName,
      moduleSpecifier: specifier, providerModuleId: "guards" };
    const endpoint = { module, exportId: "certify", memberId: null, signatureId: "boolean" };
    const signatures = [{ id: endpoint.signatureId,
      parameters: [{ name: "flag", type: { kind: "boolean" } }], returnType: { kind: "boolean" } },
    { id: "callable", parameters: [{ name: "run", type: { kind: "function", id: "run", parameters: [],
      returnType: { kind: "boolean" } } }], returnType: { kind: "boolean" } }];
    const provider = { identity, declarationMaterialization: "complete",
      ownsModule: requested => ({ kind: requested === specifier ? "owned" : "unowned" }),
      resolveModule: moduleSpecifier => ({ kind: "virtual", moduleSpecifier, virtualFileName: `${root}/guards.d.ts`,
        providerModuleId: module.providerModuleId }),
      getDeclarationModel: () => ({ moduleSpecifier: specifier, providerModuleId: module.providerModuleId,
        exports: [{ id: endpoint.exportId, name: endpoint.exportId, kind: "function", signatures }] }),
    };
    return { root, packageName, packageId, provider, endpoint,
      reference: { package: packageId, moduleSpecifier: "./plugin.js", exportId: "provider", version: "1" } };
  });
  const [author] = registrations;
  const identity = claim === "callable" ? { ...author.endpoint, signatureId: "callable" } : author.endpoint;
  const statement = { identity, projections: [], producers: [],
    origins: [{ id: 0, kind: "complete", producers: [], includesAbsence: false }], boundaries: [],
    parameters: [], captures: [], result: 0, thrown: 0, writes: [], retention: [], callbacks: [],
    invocationOnlyParameters: [], suspends: false, bindingDependent: false, ...claimedEffects };
  const library = { package: author.packageId, path: `${author.root}/library.json`, roles: [], declaredSummaries: [statement] };
  const options = analysisInput(fixture, "sdk-minimal", source, ["guarded"]);
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
    providerPackages: registrations.map(({ root, packageName }) => ({ root, name: packageName })),
    declarationProviders: registrations.map(({ reference }) => reference),
    externalEntries: options.snapshot.contributions.externalEntries,
    extraFiles: { [library.path]: JSON.stringify(library) },
  });
  const captured = snapshot.source.input;
  const packages = { ...captured.packages, libraryData: [library],
    packages: captured.packages.packages.map(row => row.id === author.packageId ? { ...row, libraryEntry: library.path } : row) };
  const extensions = fixture.front.createCheckerExtensions(registrations.map(({ reference, provider }) =>
    ({ reference, value: { kind: "declaration-provider", value: provider } })));
  const input = { ...options, snapshot: { ...snapshot, source: fixture.preparedSource({ ...captured, packages }) }, extensions };
  assert.deepEqual(fixture.snapshots.verifySnapshot(input.snapshot, fixture.front.extensionReferencesOf(extensions)), []);
  return { input, statement };
}

function callerSites(module) {
  const guarded = module.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration");
  const body = module.bodies.find(row => row.root === guarded.body);
  assert.ok(body);
  const conditional = guarded.body.statements.nodes[0];
  assert.equal(conditional.kind, "IfStatement");
  const checker = conditional.expression;
  const lookalike = conditional.thenStatement.expression;
  assert.equal(checker.kind, "CallExpression");
  assert.equal(lookalike.kind, "CallExpression");
  return { body: body.body, sites: [checker, lookalike] };
}

test("a registered provider guarantee belongs to its selected authored condition, not an equal peer", async () => {
  const fixture = await loadFrontFixture();
  const { input, statement } = installedProviders(fixture, {});
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const { body, sites } = callerSites(module);
  const endpoints = sites.map(site => {
    assert.equal(site.tsonic.core.provider.kind, "available");
    assert.notEqual(site.tsonic.core.provider.value, null);
    return site.tsonic.core.provider.value;
  });
  assert.notEqual(endpoints[0], endpoints[1]);
  const guarantee = captured.value.nativeGuaranteeOf(endpoints[0]);
  assert.equal(guarantee?.statement === statement, true);
  assert.equal(captured.value.nativeGuaranteeOf(endpoints[1]), null);
  const verification = {
    definitionExists: definition => captured.value.checked.declarationSourceOf(definition) !== null,
    definitionOfExport: identity => libraryExportKey(identity) === libraryExportKey(guarantee.statement.identity)
      ? endpoints[0] : null,
  };
  const crossed = { ...captured.value.libraries, guarantees: [{ ...guarantee, declaration: endpoints[1] }] };
  assert.deepEqual(verifyLibraries(crossed, verification).map(({ rule, site }) => [rule, libraryExportKey(site.identity)]),
    [["summary-binding-definition-exact", libraryExportKey(statement.identity)]]);
  const compiled = analyzeHostProgram(input);
  assert.equal(compiled.kind, "ok", JSON.stringify(compiled.diagnostics));
  const { index } = compiled.value;
  assert.equal(index.nativeFactsKey, nativeFactsKey(input.snapshot.nativeFacts));
  const carrierTypes = [];
  for (const [ordinal, endpoint] of endpoints.entries()) {
    const summary = index.summaries.find(row => row.key.kind === "declared" && row.key.execution.request.definition === endpoint);
    assert.ok(summary);
    assert.equal(summary.key.execution.provided, 1);
    assert.equal(summary.returns, true);
    assert.equal(summary.unwinds, true);
    const signature = index.types.signatures[summary.signature];
    assert.equal(signature.declaration, endpoint);
    carrierTypes.push([signature.parameters[0].type, signature.result]);
    assert.equal(summary.parameters[0].writes.kind, ordinal === 0 ? "complete" : "open");
    assert.equal(summary.retention.length, ordinal === 0 ? 0 : 1);
    assert.equal(summary.retention[0]?.into.kind, ordinal === 0 ? undefined : "external");
    const edges = index.dependencyInventory.dependencies.filter(row => row.reason === "call" && row.target.kind === "declared"
      && row.target.execution.request.definition === endpoint);
    assert.equal(edges.length, 1);
    assert.deepEqual(edges[0].at, { body, node: sites[ordinal].id });
  }
  assert.deepEqual(carrierTypes[0], carrierTypes[1]);
});

test("an actual zero-argument callable overload can admit a guarantee without an input mapping", async () => {
  const fixture = await loadFrontFixture();
  const valid = installedProviders(fixture, { callbacks: [zeroInputCallback] }, { claim: "callable" });
  const captured = captureSourceBarrier(valid.input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const [admitted] = captured.value.libraries.guarantees;
  assert.equal(admitted.statement === valid.statement, true);
  const { identity } = valid.statement;
  const providerModule = captured.value.libraries.sources.flatMap(library => library.modules).find(module =>
    libraryExportKey({ ...identity, module: module.identity }) === libraryExportKey(identity));
  assert.ok(providerModule);
  const callable = providerModule.exports.find(declaration => declaration.id === identity.exportId)
    ?.signatures.find(signature => signature.id === identity.signatureId);
  assert.equal(callable?.parameters.length, 1);
  const formalType = providerModule.types[callable.parameters[0].type];
  assert.equal(formalType.kind, "function");
  assert.equal(formalType.signature.parameters.length, 0);
  const caller = captured.value.modules.find(row => row.module.module === valid.input.snapshot.entryPoint).module;
  for (const site of callerSites(caller).sites) {
    assert.equal(site.tsonic.core.provider.kind, "available");
    assert.notEqual(site.tsonic.core.provider.value, admitted.declaration);
    assert.equal(captured.value.nativeGuaranteeOf(site.tsonic.core.provider.value), null);
  }
});

test("the registration rejects a zero-input callback claim on a Boolean formal", async () => {
  const fixture = await loadFrontFixture();
  const { input, statement } = installedProviders(fixture, { callbacks: [zeroInputCallback] });
  const result = captureSourceBarrier(input);
  assert.equal(result.kind, "refused", "selecting the actual Boolean endpoint cannot admit a callback claim");
  assert.equal("value" in result, false);
  assert.deepEqual(result.diagnostics.map(row => [row.code.name, row.source, row.evidence]), [
    ["TSONIC_LIBRARY_SUMMARY_BINDING_INVALID", "libraries", [libraryExportKey(statement.identity)]],
  ]);
});

test("both Libraries verifiers independently reject the same noncallable callback claim", async () => {
  const fixture = await loadFrontFixture();
  const { input, statement } = installedProviders(fixture, {});
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { checked, libraries } = captured.value;
  const [guarantee] = libraries.guarantees;
  assert.equal(guarantee.statement === statement, true);
  const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const provider = callerSites(module).sites[0].tsonic.core.provider;
  assert.equal(provider.kind, "available");
  assert.notEqual(provider.value, null);
  assert.equal(guarantee.declaration, provider.value);
  const identity = libraryExportKey(statement.identity);
  const verification = {
    definitionExists: definition => checked.declarationSourceOf(definition) !== null,
    definitionOfExport: target => libraryExportKey(target) === identity ? provider.value : null,
  };
  assert.deepEqual(verifyAuthoredSummaries(libraries, [statement]), []);
  assert.deepEqual(verifyLibraries(libraries, verification), []);
  const invalidClaim = { ...statement, callbacks: [zeroInputCallback] };
  const invalidLibraries = { ...libraries, guarantees: [{ ...guarantee, statement: invalidClaim }] };
  const findings = rows => rows.map(({ rule, site, detail }) =>
    [rule, site.table, site.index, libraryExportKey(site.identity), detail.map(({ kind, value }) => [kind, value])]);
  const expectedFinding = [["authored-summary-callback-formal-callable", "callback", 0, identity, [["text", encodeKey(0)]]]];
  assert.deepEqual([
    findings(verifyAuthoredSummaries(libraries, [invalidClaim])),
    findings(verifyLibraries(invalidLibraries, verification)),
  ], [expectedFinding, expectedFinding]);
});
