import { insertFixtureType } from "./fixtures/types-construction.mjs";
import assert from "node:assert/strict";
import { suppliedTirScopes, tirFixtureBodyVerifier, tirFixtureVerifier } from "./fixtures/typed-occurrence-witnesses.mjs";
import { isDeepStrictEqual } from "node:util";
import { before, test } from "node:test";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { checkedDomain } from "./fixtures/front/checked-domain.mjs";
import { expectedComposedAdd } from "./fixtures/elaborate/add-composed.expected.mjs";

let fixture;
let wiring;
let pipeline;
let semanticQueries;
let query;
let irTir;
let verifyBody;
let verifyChapter;
let irMir;
let lowerMirStep;
let inferenceStep;

before(async () => {
  assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined, true, "the actual aggregate resource guard is required");
  fixture = await loadFrontFixture();
  ({ pipelineWiring: wiring } = await import("../../packages/host/dist/pipeline/wiring.js"));
  pipeline = await import("../../packages/host/dist/pipeline/infer-deps-step.js");
  semanticQueries = await import("../../packages/host/dist/pipeline/semantic-queries.js");
  query = await import("../../packages/host/dist/query/index.js");
  irTir = await import("../../packages/host/dist/ir-tir/index.js");
  verifyBody = await tirFixtureBodyVerifier(irTir.verifyTir);
  verifyChapter = await tirFixtureVerifier(irTir.verifyTirModule);
  irMir = await import("../../packages/host/dist/ir-mir/index.js");
  lowerMirStep = await import("../../packages/host/dist/pipeline/lower-mir-step.js");
  inferenceStep = await import("../../packages/host/dist/pipeline/inference-step.js");
});

const EXPANSION = { maximumDepth: 64, maximumVisits: 4096, maximumUnionMembers: 64, maximumIntersectionMembers: 64 };

test("an authored overload family survives independent Program publication without an activation", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { createProgramVerificationWork, parseModuleBodies, printModuleBodies } = await import("../../packages/host/dist/ir-program/index.js");
  const { verifyCallableFamilies } = await import("../../packages/host/dist/ir-program/verify-module.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const source = `
    export function pick(value: boolean): boolean;
    export function pick(value: boolean, other: boolean): boolean;
    export function pick(value: boolean, other?: boolean): boolean { return value; }
  `;
  const input = analysisInput(fixture, "sdk-minimal", source);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const { index, modules } = result.value;
  const chapter = modules.find(module => module.module === input.snapshot.entryPoint);
  assert.equal(chapter.tree.kind, "ready-root");
  const [first, second, implementation] = chapter.tree.root.statements.nodes;
  assert.equal(implementation.kind, "ready-callable");
  assert.deepEqual(chapter.callableFamilies, [{
    implementation: implementation.node.tsonic.definition,
    headers: [first.node.tsonic.definition, second.node.tsonic.definition],
  }]);
  for (const header of [first, second]) {
    assert.equal(header.node.tsonic.signatures[0].role, "advertised");
    assert.equal(header.node.tsonic.signatures[0].body, null);
  }
  const implementationBodies = index.bodies.filter(body => body.owner === implementation.node.tsonic.definition);
  assert.equal(implementationBodies.length, 1);
  assert.equal(implementationBodies[0].kind, "template");
  assert.equal(index.dependencyInventory.operations.length, 1);
  const bytes = printModuleBodies(index, chapter);
  const decoded = parseModuleBodies(index, bytes);
  assert.equal(decoded.kind, "parsed", decoded.kind === "invalid-text" ? JSON.stringify(decoded) : undefined);
  assert.deepEqual(decoded.value.callableFamilies, chapter.callableFamilies);
  assert.equal(printModuleBodies(index, decoded.value), bytes);

  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok");
  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const proof = typed.value.verifierOf(input.snapshot.entryPoint);
  const findings = [];
  const resources = createProgramVerificationWork(input.limits.instantiation, createAccount(input.limits.dataflow));
  assert.equal(verifyCallableFamilies(decoded.value, proof, resources, findings), null);
  assert.deepEqual(findings, []);
  const [family] = chapter.callableFamilies;
  const changed = { ...chapter, callableFamilies: [{ ...family, headers: [...family.headers].reverse() }] };
  assert.equal(verifyCallableFamilies(changed, proof, resources, findings), null);
  assert.deepEqual(findings.map(finding => finding.rule), ["chunk-callable-families-exact"]);

  const headerReads = [];
  const headers = new Array(family.headers.length);
  for (const [ordinal, header] of family.headers.entries()) Object.defineProperty(headers, ordinal, { get() {
    headerReads.push(ordinal);
    return header;
  } });
  const beforeHeader = 4 + 2 * family.implementation.length;
  const under = createAccount({ ...input.limits.dataflow, maximumWork: beforeHeader });
  const bounded = createProgramVerificationWork(input.limits.instantiation, under);
  const withheld = { ...chapter, callableFamilies: [{ ...family, headers }] };
  const stopped = verifyCallableFamilies(withheld, proof, bounded, []);
  assert.equal(stopped === accountFailure(under), true);
  assert.equal(stopped.kind, "resource-limit");
  assert.deepEqual(headerReads, []);
});

test("an exported alias retains each actual overload endpoint across the Program signature image", async () => {
  const { createModuleBindingViews, resolveModuleExport } = await import("../../packages/host/dist/ir-hir/index.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { createProgramVerificationWork, parseModuleBodies, printModuleBodies } = await import("../../packages/host/dist/ir-program/index.js");
  const { verifyCallableFamilies } = await import("../../packages/host/dist/ir-program/verify-module.js");
  const snapshot = fixture.projectSnapshot({ sourceFiles: {
    "main.ts": 'export { pick as exposed } from "./original.js";',
    "original.ts": `
      export function pick(flag: boolean): boolean;
      export function pick(flag: boolean, other: boolean): boolean;
      export function pick(flag: boolean, other?: boolean): boolean { return flag; }
      export function peer(flag: boolean): boolean;
      export function peer(flag: boolean, other: boolean): boolean;
      export function peer(flag: boolean, other?: boolean): boolean { return !flag; }
    `,
  }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const input = { ...analysisInput(fixture, "sdk-minimal", ""), snapshot };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const { index, modules } = published.value;
  const original = fixture.moduleOf(fixture.packageOf("/project"), "src/original.ts");
  const chapter = modules.find(row => row.module === original);
  const facade = index.modules.find(row => row.module === snapshot.entryPoint);
  assert.ok(chapter && facade);
  const [family, peer] = chapter.callableFamilies;
  const exported = facade.exports.find(row => row.name === "exposed");
  assert.ok(family && peer && exported);
  const definitions = [...family.headers, family.implementation];
  const aliases = createModuleBindingViews(index.modules.map(row => row.bindings));
  assert.deepEqual(resolveModuleExport(aliases, exported).target,
    { kind: "available", value: { kind: "declarations", definitions } });
  const before = typed.value.modules.get(original);
  const finalEndpoints = chapter.tree.root.statements.nodes.slice(0, 3).map(row => row.node.tsonic.signatures[0]);
  assert.deepEqual(finalEndpoints.map(row => row.declaration), definitions);
  assert.deepEqual(finalEndpoints.map(row => row.role), ["advertised", "advertised", "api-body"]);
  assert.equal(finalEndpoints.some((row, position) => row.signature !== before.tree.root.statements.nodes[position].node.tsonic.signatures[0].signature), true);
  for (const endpoint of finalEndpoints) assert.equal(index.types.signatures[endpoint.signature].declaration, endpoint.declaration);
  assert.deepEqual(index.bodies.filter(row => definitions.includes(row.owner)).map(row => [row.kind, row.owner]),
    [["template", family.implementation]]);
  const decoded = parseModuleBodies(index, printModuleBodies(index, chapter));
  assert.equal(decoded.kind, "parsed");
  const independent = typed.value.verifierOf(original);
  const verify = module => {
    const violations = [];
    const resources = createProgramVerificationWork(input.limits.instantiation, createAccount(input.limits.dataflow));
    assert.equal(verifyCallableFamilies(module, independent, resources, violations), null);
    return violations.map(row => row.rule);
  };
  assert.deepEqual(verify(decoded.value), []);
  for (const crossed of [{ ...family, implementation: peer.implementation }, { ...family, headers: [family.headers[0], family.headers[0]] },
    { ...family, headers: [...family.headers].reverse() }]) {
    assert.deepEqual(verify({ ...decoded.value, callableFamilies: [crossed, peer] }), ["chunk-callable-families-exact"]);
  }
});

test("ordered native overloads reject a different string singleton before selecting the next offer", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { usedPublicationWork } = await import("../../packages/host/dist/ir-types/work.js");
  const source = `
    function pick(value: "leafA"): boolean;
    function pick(value: "leafB"): boolean;
    function pick(value: string): boolean;
    function pick(value: string): boolean { return true; }
    export function first(): boolean { return pick("leafA"); }
    export function second(): boolean { return pick("leafB"); }
    export function wide(value: string): boolean { return pick(value); }
  `;
  const input = analysisInput(fixture, "sdk-minimal", source, ["first", "second", "wide"]);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const trace = [];
  const createRules = wiring.rules.createRuleTable;
  const typeWithTrace = (options, source) => {
    try {
      wiring.rules.createRuleTable = deps => {
        const rules = createRules(deps);
        const { call } = rules.constraints;
        return { ...rules, constraints: { ...rules.constraints, call: { ...call, evaluate: work => {
          const result = call.evaluate(work);
          if (result.kind !== "call-offer-pressure" || work.origin.length !== 'pick("leafB")'.length
            || options.snapshot.entryPoint !== work.origin.module
            || work.origin.start !== textOfSecondCall) return result;
          return { ...result, applicable: signature => {
            const before = usedPublicationWork(work.typeWork);
            const decision = result.applicable(signature);
            trace.push({ before, after: usedPublicationWork(work.typeWork), decision });
            return decision;
          } };
        } } } };
      };
      return typeSourceBarrier(options, source, createAccount(options.limits.dataflow));
    } finally {
      wiring.rules.createRuleTable = createRules;
    }
  };
  const textOfSecondCall = source.indexOf('pick("leafB")');
  const typed = typeWithTrace(input, checked.value);
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const proof = typed.value.verifierOf(input.snapshot.entryPoint);
  assert.equal(proof.module.tree.kind, "ready-root");
  const declaration = proof.module.tree.root.statements.nodes[3];
  assert.equal(declaration.kind, "ready-callable");
  const member = checked.value.callableFamilyOf(declaration.node.tsonic.definition);
  assert.equal(member.kind, "implementation");
  const { family } = member;
  const implementation = proof.module.bodies.find(body => body.owner === family.implementation && body.bindings.kind === "instantiated");
  assert.ok(implementation);
  const selected = ["first", "second", "wide"].map(name => {
    const caller = proof.module.bodies.find(body => body.bindings.kind === "instantiated" && body.owner.endsWith(`;${name}]`));
    const call = caller.root.statements.nodes[0].expression;
    assert.equal(call.kind, "CallExpression");
    assert.equal(call.tsonic.application.kind, "decided");
    const { decision, activation } = call.tsonic.application.decision.callee;
    assert.equal(decision.api.declaration, family.implementation);
    assert.equal(decision.advertised.role, "advertised");
    assert.equal(activation.body, implementation.body);
    assert.deepEqual(verifyBody(proof, caller), []);
    return decision.advertised.declaration;
  });
  assert.deepEqual(selected, family.headers);
  assert.deepEqual(trace.map(row => row.decision.value), [false, true]);
  const [mismatch] = trace;
  const comparisonWork = "leafA".length + "leafB".length;
  assert.equal(mismatch.after - mismatch.before, 3 + comparisonWork);
  trace.length = 0;
  const limited = { ...input, limits: { ...input.limits, instantiation: { ...input.limits.instantiation,
    maximumWork: mismatch.after - 1 } } };
  const captured = captureSourceBarrier(limited);
  assert.equal(captured.kind, "ok");
  const refused = typeWithTrace(limited, captured.value);
  assert.equal(refused.kind, "refused");
  assert.equal(trace.length, 1, "the later native offer must stay unopened");
  assert.equal(trace[0].after - trace[0].before, 3, "the comparison is not performed on an undercut");
  assert.equal(trace[0].decision === fixture.types.typePublicationRefusalOf(captured.value.typeWork), true);
  assert.equal(refused.diagnostics[0] === trace[0].decision.diagnostics[0], true);
});

test("a selected overload keeps its own header and separate actual implementation", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { parseModuleBodies, printModuleBodies } = await import("../../packages/host/dist/ir-program/index.js");
  const source = `
    function pick(value:true):boolean;
    function pick(value:boolean):boolean;
    function pick(value:boolean):boolean { return value; }
    function different(value:true):boolean;
    function different(value:boolean):boolean;
    function different(value:boolean):boolean { return !value; }
    export function first():boolean { return pick(true); }
    export function second(value:boolean):boolean { return pick(value); }
    function relay<T extends boolean>(value:T):boolean { return pick(value); }
    export function bound(value:boolean):boolean { return relay<boolean>(value); }
    export function narrow(value:true):boolean { return relay<true>(value); }
  `;
  const input = analysisInput(fixture, "sdk-minimal", source, ["first", "second", "bound", "narrow"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const { index, modules } = result.value;
  const chapter = modules.find(module => module.module === input.snapshot.entryPoint);
  const family = chapter.callableFamilies.find(row => row.implementation.includes(";pick"));
  const foreign = chapter.callableFamilies.find(row => row !== family);
  assert.ok(family);
  assert.ok(foreign);
  const implementation = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner === family.implementation);
  assert.ok(implementation);
  for (const [position, name] of ["first", "second"].entries()) {
    const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(`;${name}]`));
    const invoked = caller.mir.blocks.find(block => block.terminator.kind === "call").terminator;
    assert.equal(invoked.callee.kind, "direct");
    const { decision, activation } = invoked.callee.resolution;
    assert.deepEqual([decision.advertised.declaration, decision.advertised.role, decision.advertised.body],
      [family.headers[position], "advertised", null]);
    assert.deepEqual([decision.api.declaration, decision.api.role, decision.api.body],
      [family.implementation, "api-body", implementation.tir.body]);
    assert.equal(activation.body, implementation.tir.body);
    assert.equal(decision.completion.signature, implementation.tir.signature);
    assert.equal(decision.completion.completion, decision.result);
    assert.notEqual(invoked.destination, null);
    assert.equal(caller.mir.places[invoked.destination].storage, decision.result);
    const returned = caller.mir.blocks.find(block => block.terminator.kind === "return").terminator.value;
    assert.deepEqual(returned, { kind: "place", place: invoked.destination });
    const conversions = caller.mir.blocks.flatMap(block => block.statements.filter(row => row.kind === "assign"
      && row.value.kind === "convert"));
    assert.equal(conversions.length, position === 0 ? 1 : 0);
    if (position === 0) {
      assert.equal(conversions[0].value.operation.decision.operation.kind, "conversion");
      assert.equal(conversions[0].value.operation.decision.operation.embedding.conversion, "literal-fit");
      assert.deepEqual(invoked.arguments[0].operand, { kind: "place", place: conversions[0].place });
    }
  }
  const relays = chapter.bodies.filter(row => row.kind === "selected" && row.tir.owner.endsWith(";relay]"));
  assert.equal(relays.length, 2);
  for (const relay of relays) {
    const [binding] = relay.tir.bindings.bindings.methodBindings;
    const carrier = index.types.terms[binding.type];
    const ordinal = carrier.kind === "literal" ? 0 : 1;
    assert.deepEqual(carrier.kind === "literal" ? carrier.value : carrier, ordinal === 0
      ? { kind: "boolean", value: true } : { kind: "primitive", primitive: "bool" });
    const relayCall = relay.mir.blocks.find(block => block.terminator.kind === "call").terminator;
    assert.equal(relayCall.callee.kind, "direct");
    const { decision, activation } = relayCall.callee.resolution;
    assert.deepEqual([decision.advertised.declaration, decision.api.declaration, activation.body],
      [family.headers[ordinal], family.implementation, implementation.tir.body]);
    assert.equal(decision.completion.signature, implementation.tir.signature);
    const conversions = relay.mir.blocks.flatMap(block => block.statements.filter(row => row.kind === "assign" && row.value.kind === "convert"));
    assert.equal(conversions.length, ordinal === 0 ? 1 : 0);
    if (ordinal === 0) {
      assert.deepEqual(relayCall.arguments[0].operand, { kind: "place", place: conversions[0].place });
      assert.deepEqual(conversions[0].value.operation.decision.operation.embedding.proof.steps[0].from.root,
        { kind: "body", value: { body: relay.tir.body, node: relay.tir.root.statements.nodes[0].expression.arguments.nodes[0].id } });
    }
  }
  const template = chapter.bodies.find(row => row.kind === "template" && row.tir.owner.endsWith(";relay]"));
  const pending = template.tir.root.statements.nodes[0].expression.tsonic.application;
  assert.equal(pending.kind, "deferred");
  assert.equal(pending.deferred.invocation.rule, "authored-candidate");
  assert.equal(pending.deferred.invocation.input.implementation, family.implementation);
  assert.equal("candidates" in pending.deferred.invocation.input, false);
  const templateWire = irTir.printTir(template.tir);
  const templateImage = irTir.parseTir(templateWire);
  assert.equal(templateImage.kind, "parsed");
  assert.equal(irTir.printTir(templateImage.value), templateWire);
  assert.equal(chapter.bodies.some(row => row.kind === "selected" && row.tir.owner === foreign.implementation), false);
  const wire = printModuleBodies(index, chapter);
  const parsed = parseModuleBodies(index, wire);
  assert.equal(parsed.kind, "parsed");
  assert.equal(printModuleBodies(index, parsed.value) === wire, true);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok");
  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const proof = typed.value.verifierOf(input.snapshot.entryPoint);
  const unbound = proof.module.bodies.find(row => row.owner.endsWith(";relay]") && row.bindings.kind === "parametric");
  const call = unbound.root.statements.nodes[0].expression;
  const original = call.tsonic;
  assert.deepEqual(verifyBody(proof, unbound), []);
  try {
    const pending = original.application.deferred;
    call.tsonic = { ...original, application: { kind: "deferred", deferred: { ...pending, invocation: {
      ...pending.invocation, input: { ...pending.invocation.input, implementation: foreign.implementation },
    } } } };
    assert.equal(verifyBody(proof, unbound).some(finding => finding.rule === "deferred-parameters"), true);
  } finally {
    call.tsonic = original;
  }
  const body = proof.module.bodies.find(row => row.owner.endsWith(";second]") && row.bindings.kind === "instantiated");
  const wrongFamily = checked.value.callableFamilyOf(foreign.implementation);
  assert.equal(wrongFamily.kind, "implementation");
  assert.deepEqual(verifyBody(proof, body), []);
  const crossed = { ...proof, declarationOf: definition => {
    const actual = proof.declarationOf(definition);
    return definition === family.implementation ? { ...actual, family: wrongFamily } : actual;
  } };
  assert.equal(verifyBody(crossed, body).some(finding => finding.rule === "call-endpoints"), true);

  const refusedSource = `
    function bad(value:boolean):true;
    function bad(value:boolean):boolean;
    function bad(value:boolean):boolean { if (value) return true; return false; }
    export function run(value:boolean):boolean { return bad(value); }
  `;
  const refusedInput = analysisInput(fixture, "sdk-minimal", refusedSource, ["run"]);
  const lower = wiring.lowerMir.lowerToMir;
  const lowered = [];
  try {
    wiring.lowerMir.lowerToMir = (deps, body, internal, entries) => {
      assert.equal(body.root.kind, "SourceFile", "an unproved caller must not reach LowerMir");
      assert.equal(body.root.origin.module, refusedInput.snapshot.entryPoint);
      lowered.push(body.body);
      return lower(deps, body, internal, entries);
    };
    const refused = analyzeHostProgram(refusedInput);
    assert.equal(refused.kind, "refused");
    assert.equal("value" in refused, false);
    assert.equal(lowered.length, 1, "the independent module initialization still completes");
    assert.equal(refused.diagnostics.length, 1);
    const [diagnostic] = refused.diagnostics;
    assert.equal(diagnostic.source, "pipeline");
    assert.equal(diagnostic.code.rendered, "TSONIC_NATIVE_OVERLOAD_RESULT_UNAVAILABLE");
    assert.deepEqual(diagnostic.related, []);
    assert.equal(refusedSource.slice(diagnostic.site.origin.start, diagnostic.site.origin.start + diagnostic.site.origin.length), "bad(value)");
  } finally {
    wiring.lowerMir.lowerToMir = lower;
  }
});

test("named receiver fields retain the bound declaration, by-reference place and actual read footprint", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    export interface Box<T> { value: T; unused: boolean; }
    export interface Other<T> { value: T; }
    export function flag(box: Box<boolean>): boolean { return box.value; }
    export function text(box: Box<string>): string { return box.value; }
    export function other(box: Other<boolean>): boolean { return box.value; }
  `, ["flag", "text", "other"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const [box, other] = chapter.tree.root.statements.nodes.map(slot => slot.node);
  const terms = result.value.index.types.terms;
  const callable = name => chapter.tree.root.statements.nodes.find(slot => slot.kind === "ready-callable" && slot.node.name.text === name).node;
  for (const [name, definition, expected] of [["flag", box, { kind: "primitive", primitive: "bool" }],
    ["text", box, { kind: "string" }], ["other", other, { kind: "primitive", primitive: "bool" }]]) {
    const owner = callable(name).tsonic.definition;
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner === owner);
    assert.ok(selected);
    const field = definition.members.nodes[0].tsonic.definition;
    const access = selected.tir.root.statements.nodes[0].expression;
    const decision = access.tsonic.selection.decision.decision;
    assert.equal(decision.primary, field);
    assert.deepEqual(decision.selectedDeclarations, [field]);
    assert.deepEqual(decision.location, { kind: "data", receiver: "by-reference", check: { kind: "none" } });
    assert.deepEqual(terms[decision.read], expected);
    const receiver = selected.tir.locals[0].storage;
    assert.deepEqual(terms[receiver], { kind: "declared", definition: definition.tsonic.definition,
      arguments: [decision.read], facet: "instance", extent: null });
    assert.deepEqual(decision.bindings.classBindings, [{ kind: "bound",
      parameter: definition.typeParameters.nodes[0].tsonic.parameter.declaration, type: decision.read }]);
    const [facts] = selected.facts;
    const [projection] = facts.arena.projections;
    assert.equal(facts.arena.projections.length, 1);
    assert.equal(projection.projection.kind, "field");
    assert.deepEqual(projection.projection.member.decision, decision);
    const read = facts.origins.reads.find(row => row.node === access.id);
    assert.ok(read);
    assert.equal(selected.mir.places[read.place].base.kind, "place");
    assert.equal(facts.origins.writes.some(write => write.place === read.place), false);
  }

  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok");
  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const ready = name => [...typed.value.bodies.values()].find(body => body.owner === callable(name).tsonic.definition && body.bindings.kind === "instantiated");
  const local = ready("flag");
  const foreign = ready("other");
  const fieldOf = body => body.root.statements.nodes[0].expression;
  const checkedContext = typed.value.verifierOf(input.snapshot.entryPoint);
  assert.deepEqual(verifyBody(checkedContext, local), []);
  const original = fieldOf(local).tsonic;
  try {
    fieldOf(local).tsonic = { ...original, selection: fieldOf(foreign).tsonic.selection };
    assert.equal(verifyBody(checkedContext, local).some(finding => finding.rule === "member-origin"), true);
  } finally {
    fieldOf(local).tsonic = original;
  }
});

test("Typed tuple bindings preserve the actual producer and reject same-carrier crossed destinations", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    function produce(pair: [boolean, boolean]): [boolean, boolean] { return pair; }
    export function start(pair: [boolean, boolean]): boolean {
      const [first, second] = produce(pair);
      return first;
    }
  `, ["start"]);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const selected = [...typed.value.bodies.values()].find(body => body.bindings.kind === "instantiated" && body.root.kind === "Block"
    && body.root.statements.nodes[0]?.kind === "VariableStatement");
  assert.ok(selected);
  const inputOf = root => root.statements.nodes[0].declarationList.declarations.nodes[0];
  const declaration = inputOf(selected.root);
  assert.deepEqual(declaration.tsonic, { role: "destructuring" });
  assert.equal(declaration.initializer.kind, "CallExpression");
  assert.equal(declaration.name.tsonic.storage, declaration.initializer.tsonic.convertedType);
  const [first, second] = declaration.name.elements.nodes;
  assert.deepEqual([first, second].map(node => node.tsonic.declaration.local.local), [1, 2]);
  assert.equal(first.tsonic.storage, second.tsonic.storage);
  assert.equal(selected.locals.length, 3);
  const bytes = irTir.printTir(selected);
  assert.match(bytes, /tsonic=TypedPatternVariable\(\)/u);
  const decoded = irTir.parseTir(bytes);
  assert.equal(decoded.kind, "parsed");
  assert.equal(irTir.printTir(decoded.value), bytes);
  assert.notEqual(irTir.parseTir(bytes.replace("TypedPatternVariable()", "TypedPatternVariable(storage=t:0)")).kind, "parsed");
  const proof = typed.value.verifierOf(input.snapshot.entryPoint);
  assert.deepEqual(verifyBody(proof, selected), []);
  const crossed = structuredClone(selected);
  const [borrowed, destination] = inputOf(crossed.root).name.elements.nodes;
  destination.tsonic.declaration = borrowed.tsonic.declaration;
  destination.name.tsonic.declaration = borrowed.name.tsonic.declaration;
  assert.equal(verifyBody(proof, crossed).some(finding => finding.rule === "binding-storage"
    && finding.detail.some(detail => detail.kind === "text" && detail.value.includes("actual named storage"))), true);
});

test("checked enum members share only their actual authored execution roots with the verified chapter", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { inferredPartsOf } = await import("../../packages/host/dist/ir-infer/index.js");
  const input = analysisInput(fixture, "sdk-minimal",
    'export enum Code { Start = 2, End = 5, Next } export enum Word { Yes = "yes" }');
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const chapter = typed.value.modules.get(input.snapshot.entryPoint);
  assert.equal(chapter.tree.kind, "ready-root");
  const [numeric, text] = chapter.tree.root.statements.nodes.map(slot => slot.node);
  assert.equal(numeric.kind, "EnumDeclaration");
  assert.equal(text.kind, "EnumDeclaration");
  assert.notEqual(numeric.tsonic.type, text.tsonic.type);
  const table = fixture.types.viewTypes(captured.value.types);
  for (const declaration of [numeric, text]) {
    assert.deepEqual(table.terms[declaration.tsonic.type], { kind: "enum", definition: declaration.tsonic.definition });
    for (const member of declaration.members.nodes) {
      const executions = chapter.bodies.filter(execution => execution.owner === member.tsonic.definition);
      const definition = member.tsonic.definition;
      const reference = captured.value.checked.declarationSourceOf(definition);
      const original = captured.value.checked.nodeOf(reference);
      assert.equal(original.kind, "EnumMember");
      assert.equal(member.tsonic.storage, declaration.tsonic.type);
      if (member.initializer === null) {
        assert.equal(member.name.text, "Next");
        assert.equal(member.tsonic.initializer, null);
        assert.equal(executions.length, 0);
        assert.deepEqual(inferredPartsOf(definition, original), []);
        continue;
      }
      assert.equal(executions.length, 2);
      const parametric = executions.find(execution => execution.bindings.kind === "parametric");
      const instantiated = executions.find(execution => execution.bindings.kind === "instantiated");
      assert.deepEqual(inferredPartsOf(definition, original), [{ definition, part: { kind: "enum-member-value" } }]);
      assert.equal(parametric.root === member.initializer, true);
      for (const body of [parametric, instantiated]) {
        assert.equal(body.body, member.tsonic.initializer);
        assert.notEqual(body.completion, member.tsonic.storage);
        assert.equal(table.signatures[body.signature].result, body.completion);
        const placement = typed.value.placedSignatureOf({ body: body.body, bindings: body.bindings });
        assert.equal(placement.request, null);
        assert.equal(placement.signature === table.signatures[body.signature], true);
        const carrier = table.terms[body.completion];
        if (declaration === numeric) assert.deepEqual(carrier, { kind: "primitive", primitive: "int64" });
        else assert.deepEqual(carrier.value, { kind: "string", value: "yes" });
      }
    }
  }
});

test("verified enum evaluation publishes named numeric and text constants without granting runtime activation", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { printProgramIndex, parseProgramIndex } = await import("../../packages/host/dist/ir-program/index.js");
  const input = analysisInput(fixture, "sdk-minimal", 'export enum Code { Start=2, End=Start+3, Next }'
    + 'export enum Word { Yes="yes" } export enum State { Pending, Done }'
    + 'export enum Code { Other=8, OneMore } export enum Empty {}');
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const { index, modules } = result.value;
  const chapter = modules.find(module => module.module === input.snapshot.entryPoint);
  const enums = chapter.tree.root.statements.nodes.map(slot => slot.node);
  assert.notEqual(enums[0].tsonic.definition, enums[3].tsonic.definition);
  assert.equal(enums[0].tsonic.type, enums[3].tsonic.type, "merged declaration parts share the actual nominal owner");
  assert.notEqual(enums[0].tsonic.type, enums[4].tsonic.type, "an empty enum retains its own nominal owner");
  const members = new Map(enums.flatMap(declaration => declaration.members.nodes.map(member => [member.name.text, member])));
  const values = new Map(index.constants.map(row => [row.reference.member, row]));
  assert.equal(values.size, members.size);
  for (const [name, expected] of [["Start", 2n], ["End", 5n], ["Next", 6n], ["Yes", "yes"], ["Pending", 0n], ["Done", 1n],
    ["Other", 8n], ["OneMore", 9n]]) {
    const member = members.get(name);
    const record = values.get(member.tsonic.definition);
    assert.equal(record.reference.context, "enum-member");
    assert.equal("initializer" in record.reference, false);
    assert.equal(record.reference.bindings.kind, "instantiated");
    const published = index.bodies.filter(body => body.owner === member.tsonic.definition);
    assert.equal(published.length, member.initializer === null ? 0 : 1);
    assert.equal(published.every(body => body.kind === "template"), true);
    if (typeof expected === "string") {
      assert.equal(record.value.kind, "string");
      assert.equal(record.value.value, expected);
    } else {
      assert.equal(record.value.kind, "number");
      assert.deepEqual(record.value.value, { numerator: expected, denominator: 1n, negativeZero: false });
    }
  }
  assert.equal(index.dependencyInventory.operations.length, 1, "only the actual module initializer is a runtime operation");
  const printed = printProgramIndex(index);
  assert.match(printed, /EnumConstantReference\(member=def:/u);
  const roundTrip = parseProgramIndex(printed);
  assert.equal(roundTrip.kind, "parsed");
  assert.deepEqual(roundTrip.value.constants, index.constants);

  const bounded = { ...input, limits: { ...input.limits, evaluation: { ...input.limits.evaluation, maximumSteps: 0 } } };
  const refused = analyzeHostProgram(bounded);
  assert.equal(refused.kind, "refused");
  assert.equal("value" in refused, false);
  assert.equal(refused.diagnostics[0].source, "evaluate");
  assert.deepEqual(refused.diagnostics[0].arguments, [{ kind: "text", value: "evaluation.maximumSteps" }, { kind: "number", value: 0 }]);
});

test("an enum read keeps its verified member and value carrier through both syntax codecs", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { printModuleBodies, parseModuleBodies } = await import("../../packages/host/dist/ir-program/index.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal", "export enum Code { Start=2, Other=2, End=Start+3 }");
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const context = typed.value.verifierOf(input.snapshot.entryPoint);
  const chapter = typed.value.modules.get(input.snapshot.entryPoint);
  const [start, other, end] = chapter.tree.root.statements.nodes[0].node.members.nodes;
  const producer = chapter.bodies.find(body => body.owner === start.tsonic.definition && body.bindings.kind === "parametric");
  const consumer = chapter.bodies.find(body => body.owner === end.tsonic.definition && body.bindings.kind === "parametric");
  const original = consumer.root.left.tsonic;
  const selected = captured.value.checked.declarationSourceOf(start.tsonic.definition);
  const crossed = captured.value.checked.declarationSourceOf(other.tsonic.definition);
  assert.equal(selected.kind === "item" && crossed.kind === "item", true);
  assert.deepEqual(original.resolution, { kind: "enum-member", declaration: selected.value, aliases: [],
    bindings: { kind: "instantiated", bindings: { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] } } });
  assert.equal(original.type, producer.completion);
  assert.deepEqual(verifyBody(context, consumer), []);

  for (const [resolution, expected] of [[{ ...original.resolution, declaration: crossed.value }, ["enum-reference-exact"]],
    [{ ...original.resolution, bindings: { kind: "parametric" } }, ["binding-vector-complete", "enum-reference-exact"]],
    [{ kind: "definition", definition: start.tsonic.definition, aliases: [] }, ["binding-vector-complete", "enum-reference-exact"]]]) {
    consumer.root.left.tsonic = { ...original, resolution };
    assert.deepEqual(verifyBody(context, consumer).map(finding => finding.rule), expected, resolution.kind);
  }
  consumer.root.left.tsonic = original;
  const text = irTir.printTir(consumer);
  assert.match(text, /enum-member\(/u);
  assert.equal(isDeepStrictEqual(irTir.parseTir(text), { kind: "parsed", value: consumer }), true);

  const analyzed = analyzeHostProgram(input);
  assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
  const actual = analyzed.value.modules.find(module => module.module === input.snapshot.entryPoint);
  const document = printModuleBodies(analyzed.value.index, actual);
  assert.match(document, /enum-member\(/u);
  const parsed = parseModuleBodies(analyzed.value.index, document);
  assert.equal(parsed.kind, "parsed");
  assert.equal(printModuleBodies(analyzed.value.index, parsed.value), document);
});

test("a qualified enum constant uses its actual declaration qualifier rather than opening a runtime receiver", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { printModuleBodies, parseModuleBodies } = await import("../../packages/host/dist/ir-program/index.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const source = "export enum Code { Start=2, Same=2, End=Code.Start+3 } export enum Other { Start=2 }";
  const input = analysisInput(fixture, "sdk-minimal", source);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const context = typed.value.verifierOf(input.snapshot.entryPoint);
  const chapter = typed.value.modules.get(input.snapshot.entryPoint);
  const [code, other] = chapter.tree.root.statements.nodes.map(slot => slot.node);
  const [start, same, end] = code.members.nodes;
  const consumer = chapter.bodies.find(body => body.owner === end.tsonic.definition && body.bindings.kind === "parametric");
  const access = consumer.root.left;
  const selected = captured.value.checked.declarationSourceOf(start.tsonic.definition);
  const crossed = captured.value.checked.declarationSourceOf(same.tsonic.definition);
  assert.equal(selected.kind === "item" && crossed.kind === "item", true);
  assert.equal(access.kind, "PropertyAccessExpression");
  assert.equal(access.tsonic.role, "enum-member");
  assert.deepEqual(access.expression.tsonic, { role: "enum-qualifier", nominal: code.tsonic.definition });
  assert.deepEqual(access.tsonic.resolution, { kind: "enum-member", declaration: selected.value, aliases: [],
    bindings: { kind: "instantiated", bindings: { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] } } });
  assert.deepEqual(verifyBody(context, consumer), []);

  const original = access.tsonic;
  access.tsonic = { ...original, resolution: { ...original.resolution, declaration: crossed.value } };
  assert.equal(verifyBody(context, consumer).some(finding => finding.rule === "enum-reference-exact"), true);
  access.tsonic = original;
  const qualifier = access.expression.tsonic;
  access.expression.tsonic = { ...qualifier, nominal: other.tsonic.definition };
  assert.equal(verifyBody(context, consumer).some(finding => finding.rule === "enum-reference-exact"), true);
  access.expression.tsonic = qualifier;
  const text = irTir.printTir(consumer);
  assert.match(text, /enum-qualifier/u);
  assert.equal(isDeepStrictEqual(irTir.parseTir(text), { kind: "parsed", value: consumer }), true);

  const analyzed = analyzeHostProgram(input);
  assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
  const actual = analyzed.value.modules.find(module => module.module === input.snapshot.entryPoint);
  const document = printModuleBodies(analyzed.value.index, actual);
  assert.match(document, /enum-qualifier/u);
  const parsed = parseModuleBodies(analyzed.value.index, document);
  assert.equal(parsed.kind, "parsed");
  assert.equal(printModuleBodies(analyzed.value.index, parsed.value), document);
});

test("a qualified enum constant crosses an actual import binding without borrowing a namespace value", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const base = analysisInput(fixture, "sdk-minimal");
  const snapshot = fixture.projectSnapshot({
    sourceFiles: {
      "main.ts": "import { Code as Qualified } from './codes.js'; export enum Output { Result=Qualified.Start+3 }",
      "codes.ts": "export enum Code { Start=2 }",
    },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
  });
  const input = { ...base, snapshot };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const context = typed.value.verifierOf(input.snapshot.entryPoint);
  const chapter = typed.value.modules.get(input.snapshot.entryPoint);
  const output = chapter.tree.root.statements.nodes.find(slot => slot.node.kind === "EnumDeclaration").node.members.nodes[0];
  const consumer = chapter.bodies.find(body => body.owner === output.tsonic.definition && body.bindings.kind === "parametric");
  const access = consumer.root.left;
  assert.equal(access.tsonic.resolution.aliases.length, 1);
  const [binding] = access.tsonic.resolution.aliases;
  assert.equal(captured.value.checked.nodeOf(binding).kind, "ImportSpecifier");
  assert.equal(captured.value.checked.nodeOf({ kind: "item", value: access.tsonic.resolution.declaration }).name.text, "Start");
  assert.deepEqual(verifyBody(context, consumer), []);
  const original = access.tsonic;
  access.tsonic = { ...original, resolution: { ...original.resolution, aliases: [] } };
  assert.equal(verifyBody(context, consumer).some(finding => finding.rule === "enum-reference-exact"), true);
  access.tsonic = original;
  const analyzed = analyzeHostProgram(input);
  assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
});

test("initial and predecessor-derived enum types carry their authored value sources", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { printHir, parseHir } = await import("../../packages/host/dist/ir-hir/index.js");
  const input = analysisInput(fixture, "sdk-minimal", "export enum Chain { Zero, One=Zero+1, Two, Three=Two+1 }");
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const source = captured.value.enums[0];
  const [zero, one, two, three] = source.declaration.members.nodes;
  const oneSource = { definition: one.tsonic.declaration.definition, body: one.tsonic.initializer };
  assert.equal(zero.tsonic.valueSource, null);
  assert.deepEqual(one.tsonic.valueSource, oneSource);
  assert.equal(two.tsonic.valueSource === one.tsonic.valueSource, true);
  assert.deepEqual(three.tsonic.valueSource, { definition: three.tsonic.declaration.definition, body: three.tsonic.initializer });
  const text = printHir(source.module.module);
  const parsed = parseHir(text);
  assert.equal(parsed.kind, "parsed");
  assert.equal(printHir(parsed.value), text);

  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const rows = new Map(result.value.index.constants.map(row => [row.reference.member, row.value]));
  for (const [member, expected] of [[zero, 0n], [one, 1n], [two, 2n], [three, 3n]]) {
    const value = rows.get(member.tsonic.declaration.definition);
    assert.equal(value.kind, "number");
    assert.equal(value.value.numerator, expected);
    assert.deepEqual(result.value.index.types.terms[value.type], { kind: "primitive", primitive: "int64" });
  }
});

test("authored fractional enum members use the selected exact Float64 literal format", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const analyze = text => {
    const input = analysisInput(fixture, "sdk-minimal", text);
    return { result: analyzeHostProgram(input), entryPoint: input.snapshot.entryPoint };
  };
  const authored = analyze("export enum Measure { Ratio=1.5, Scaled=125e-2 }");
  assert.equal(authored.result.kind, "ok", JSON.stringify(authored.result.diagnostics));
  const { index, modules } = authored.result.value;
  const chapter = modules.find(module => module.module === authored.entryPoint);
  const named = chapter.tree.root.statements.nodes[0].node;
  const expectedBits = new Map([["Ratio", 0x3ff8000000000000n], ["Scaled", 0x3ff4000000000000n]]);
  for (const member of named.members.nodes) {
    const row = index.constants.find(record => record.reference.member === member.tsonic.definition);
    assert.equal(row.reference.context, "enum-member");
    assert.deepEqual(index.types.terms[row.value.type], { kind: "primitive", primitive: "float64" });
    assert.equal(row.value.kind, "floating");
    assert.equal(row.value.bits, expectedBits.get(member.name.text));
  }
  const implicit = analyze("export enum Measure { Ratio=1.5, Next }");
  assert.equal(implicit.result.kind, "refused");
  assert.equal("value" in implicit.result, false);
  assert.equal(implicit.result.diagnostics.at(-1).source, "decls");
  assert.equal(implicit.result.diagnostics.at(-1).message, "An implicit enum member requires a completed integral predecessor.");
});

for (const resultAnnotation of [": number", ""])
test(`real SDK source add with ${resultAnnotation === "" ? "inferred" : "annotated"} result passes HIR, genuine Decls/Rules/Infer, composed TIR and actual LowerMir/MIR`, () => {
  const source = `export function add(a: number, b: number)${resultAnnotation} { return a + b; }\n`;
  const { checked, interner, typeWork, module, snapshot } = fixture.checkedModuleOf(source);
  const { types, hir } = fixture;
  assert.deepEqual(fixture.verifyChecked(checked, interner), [], "the actual checked source passes HIR");
  const nodes = hir.indexSyntaxTree(checked.tree);
  const domain = checkedDomain(checked, hir);
  const items = new Map(checked.items.map(item => [item.definition, nodes[item.node]]));
  items.set(checked.tree.tsonic.definition, checked.tree);
  const definitionTable = wiring.decls.describeDefinitions({ module: checked, nodes }, hir.deriveDeclarationScopes(checked, nodes), []);
  const descriptions = new Map(definitionTable.definitions.map(description => [description.definition, description]));
  const declarationOf = definition => {
    const item = items.get(definition);
    const description = descriptions.get(definition);
    return item === undefined || description === undefined ? null : { scope: description.generics,
      parameterCount: "parameters" in item && "nodes" in item.parameters ? item.parameters.nodes.length : null,
      endpoints: "signatures" in item.tsonic ? item.tsonic.signatures : [] };
  };
  const inputs = { modules: [{ module: checked, nodes }], types: interner, typeWork, typeExpansion: EXPANSION,
    bindingScopeOf: definition => descriptions.get(definition)?.generics ?? assert.fail("actual checked scope required") };
  const deps = pipeline.inferDepsOf({ typeWork, structuralCuts: domain.sources.structuralCuts, cuts: domain.sources.cuts, checkedNodeOf: domain.nodeOf,
    callableFamilyOf: domain.callableFamilyOf,
    bindingScopeOf: definition => descriptions.get(definition)?.generics ?? assert.fail("actual checked scope required"),
    rules: { libraries: { sources: [], sourceRoles: [], guarantees: [] }, types: interner,
      selectedNativeFacts: snapshot.nativeFacts, typeExpansion: EXPANSION },
    hirBody: body => domain.bodyOf.get(body) ?? assert.fail("the requested body is not in the ready module"),
    itemOf: definition => items.get(definition) ?? assert.fail("the requested declaration is not in the ready module"),
    bindings: [checked.bindings], ...hir.createModuleBindingViews([checked.bindings]),
    limits: { maximumVariablesPerGroup: 32, maximumAtomicContributionsPerGroup: 32 },
    graph: { maximumWork: 4096, maximumResultEntries: 4096 },
  });
  const grouped = wiring.infer.groupsOf(deps, checked.bodies.map(body => body.body));
  assert.equal(grouped.kind, "ok");
  const table = types.viewTypes(interner);
  const tableOf = () => table;
  const base = { declarations: inputs, instantiation: { maximumWork: 65536, maximumCreatedRecords: 65536 } };
  const formSites = wiring.validate.indexFormDiagnostics({ role: "source", scopeOf: domain.sources.formScopeOf }, checked);
  assert.equal(formSites.length, 0);
  const semanticInputs = { inference: deps, groups: grouped.value, sources: domain.sources,
    forms: semanticQueries.formDiagnosticsQuery(base, site => formSites.includes(site)), projectForms: new Map(), groupForms: () => formSites,
    bindingScopeOf: definition => descriptions.get(definition).generics,
    verification: (group, constraints) => ({ types: table, selectedNativeFacts: snapshot.nativeFacts, declarationOf, nominalOf: () => null,
      nodeExists: reference => domain.nodeOf(reference) !== null, localExists: domain.localExists,
      bindingScopes: constraints.constraints.flatMap(set => set.constraints.filter(constraint => constraint.kind === "flow")
        .map(() => descriptions.get(domain.bodyOf.get(set.body).owner).generics)) }) };
  const registered = semanticQueries.createSourceSemanticQueries(base, semanticInputs).queries;
  const database = query.createDatabase(base, { maximumRecords: 65536 },
    () => assert.fail("add's ready declarations and group-local placement must not close an active key"), "recorded");
  const solved = new Map();
  for (const group of grouped.value) {
    const finished = database.run(registered.solutionOf, group.id);
    assert.equal(finished.kind, "completed");
    assert.equal(finished.value.positions.every(position => position.error === null), true);
    for (const constraints of finished.value.constraints.constraints)
      solved.set(constraints.body, { ...finished.value, constraints });
  }
  assert.equal(database.trace().some(event => event.kind === "dependency" && event.state === "active"), false);
  for (const [body, record] of solved) {
    const checkedBody = domain.bodyOf.get(body);
    assert.deepEqual(record.constraints.constraints.map(constraint => constraint.kind),
      checkedBody.root.kind === "SourceFile" ? [] : ["op", "flow"]);
  }
  const typed = new Map();
  const elaborateDeps = { cuts: domain.sources.cuts, bodyOf: identity => domain.sources.bodies.get(identity) ?? null, types: interner, typeWork, rules: deps.rules, nodeOf: domain.nodeOf, typeOf: type => types.readType(interner, type),
    staticStorageOf: () => null,
    memberSelectionOf: () => assert.fail("This fixture has no selected accessor."),
    enumValueTypeOf: () => assert.fail("This fixture has no enum value occurrence."),
    signatureOf: signature => types.readSignature(interner, signature), bindingOf: deps.bindingOf, checkerDiagnosticsOf: () => checked.checkerDiagnostics };
  const elaborate = body => {
    const record = solved.get(body.body);
    const result = wiring.elaborate.elaborate(elaborateDeps, {
      instance: { body: body.body, bindings: { kind: "parametric" } }, scope: descriptions.get(body.owner).generics,
      body, layoutAlias: null, typing: { kind: "ready", constraints: record.constraints, solution: record.solution, template: null },
      nestedBodies: body.nestedBodies.map(nested => typed.get(nested)), initializers: [],
    });
    assert.equal(result.kind, "ok");
    typed.set(body.body, result.value);
    return result.value;
  };
  const functionBody = checked.bodies.find(body => body.root.kind === "Block");
  const moduleBody = checked.bodies.find(body => body.root.kind === "SourceFile");
  const endpoint = checked.tree.statements.nodes[0].tsonic.signatures[0];
  const declared = database.run(registered.declaredSignatureOf, { definition: endpoint.declaration,
    endpoint: endpoint.role, ordinal: 0, bindings: { kind: "parametric" } });
  assert.equal(declared.kind, "completed");
  assert.equal(functionBody.owner, checked.tree.statements.nodes[0].tsonic.definition);
  const actualFunction = elaborate(functionBody);
  assert.equal(actualFunction.signature, declared.value.id);
  const float64 = insertFixtureType(types, interner, { kind: "primitive", primitive: "float64" });
  assert.equal(isDeepStrictEqual(actualFunction, expectedComposedAdd(functionBody, { signature: actualFunction.signature, float64,
    parameters: checked.tree.statements.nodes[0].parameters.nodes })), true,
    "the authored saved expectation is consumed, not derived from output");
  const actualModule = elaborate(moduleBody);
  assert.equal(actualModule.root.kind, "SourceFile");
  assert.equal(actualModule.root.statements.nodes[0].node.body === actualFunction.root, true, "one canonical typed subtree");
  for (const [index, parameter] of actualFunction.params.entries()) {
    assert.equal(actualModule.root.statements.nodes[0].node.parameters.nodes[index] === parameter, true,
      "the module and body share the one actual selected parameter occurrence");
    assert.equal(parameter.parent, checked.tree.statements.nodes[0].id);
    assert.equal(parameter.parent === actualFunction.root.id, false, "the actual header parent is not rewritten to the body root");
    assert.equal(parameter.id, functionBody.locals[index].declaration.value.node);
    assert.equal(functionBody.locals[index].declaration.kind, "item");
    assert.equal(functionBody.locals[index].declaration.value.owner, parameter.tsonic.declaration);
    assert.equal("acceptsOmission" in parameter.tsonic, false, "the header does not duplicate signature omission authority");
  }
  assert.deepEqual(types.readType(interner, actualModule.completion), { kind: "intrinsic", intrinsic: "void" });
  const publication = { module, tree: { kind: "ready-root", root: actualModule.root }, bodies: checked.bodies.map(body => typed.get(body.body)) };
  const verifier = { source: checked, module: publication, types: tableOf(), declarationOf, declarationSourceOf: domain.declarationSourceOf,
    selectedNativeFacts: snapshot.nativeFacts,
    layoutAliasOf: null,
    bindingScopesOf: suppliedTirScopes(target => {
      if (target.kind === "module") return target.module === module ? [] : null;
      const body = domain.bodyOf.get(target.instance.body);
      const scope = descriptions.get(body?.owner)?.generics;
      if (scope === undefined) return null;
      return body.root.kind === "SourceFile" ? [scope, scope,
        ...checked.tree.statements.nodes.map(statement => descriptions.get(statement.tsonic.definition).generics)] : [scope];
    }),
    staticStorageOf: () => null,
    memberTableOf: () => null, bodyOf: instance => instance.bindings.kind === "parametric" ? typed.get(instance.body) ?? null : null,
    nominalOf: () => null, nodeOf: domain.nodeOf, localExists: domain.localExists, diagnostics: checked.checkerDiagnostics };
  assert.deepEqual(verifyChapter(verifier, publication), [], "the genuine composed typed module passes its barrier");
  for (const body of publication.bodies) assert.deepEqual(verifyBody(verifier, body), [], "each canonical body passes TIR");
  const scope = descriptions.get(functionBody.owner).generics;
  assert.deepEqual([scope.classParameters.length, scope.methodParameters.length, scope.capturedParameters.length, scope.selfOwners.length],
    [0, 0, 0, 0], "the actual checked declaration has no class, method, captured or self formal slots");
  const bindings = { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] };
  const selected = { body: functionBody.body, bindings: { kind: "instantiated", bindings } };
  const record = solved.get(functionBody.body);
  const completedParts = database.run(registered.solutionOf, record.group.id);
  assert.equal(completedParts.kind, "completed");
  const actualParts = completedParts.value.group.signatures.filter(part => part.definition === functionBody.owner).map(part =>
    inferenceStep.projectInferredPart({ query: registered.solutionOf.name, key: record.group.id }, completedParts.value,
      { kind: "inferred-part", part }, database.errorOf));
  assert.equal(actualParts.length, resultAnnotation === "" ? 1 : 0);
  const selectedSignature = wiring.decls.placeSignature(inputs, { kind: "callable-body", instance: selected, parts: actualParts, contextual: [] },
    { query: "typedBody", key: [selected.body, types.artifactBindingsData(selected.bindings)] }, domain.sources.cuts);
  assert.equal(selectedSignature.kind, "done");
  assert.equal(selectedSignature.value.kind, "ok");
  assert.equal(selectedSignature.value.value.signature.id, actualFunction.signature, "actual selected empty-scope placement preserves the canonical signature");
  assert.equal(selectedSignature.value.value.request.bindings === selected.bindings, true, "the actual complete environment accompanies the answer");
  const replay = template => wiring.elaborate.elaborate(elaborateDeps, { instance: selected, scope, body: functionBody, layoutAlias: null,
    typing: { kind: "ready", constraints: record.constraints, solution: record.solution, template }, nestedBodies: [], initializers: [] });
  assert.throws(() => replay(null), /without its template/u);
  assert.throws(() => replay({ ...actualFunction, owner: moduleBody.owner }), /actual parametric body template/u);
  const selectedResult = replay(actualFunction);
  assert.equal(selectedResult.kind, "ok");
  const actualExecution = selectedResult.value;
  assert.equal(actualExecution.root === actualFunction.root, false, "the selected body is genuinely elaborated from checked input, not cloned and retagged TIR");
  assert.equal(actualExecution.bindings === selected.bindings, true);
  assert.equal(actualExecution.signature, selectedSignature.value.value.signature.id);
  const selectedPublication = { ...publication, bodies: [...publication.bodies, actualExecution] };
  const selectedVerifier = { ...verifier, module: selectedPublication, bodyOf: instance => instance.body === selected.body
    && types.artifactBindingsKey(instance.bindings) === types.artifactBindingsKey(selected.bindings) ? actualExecution : verifier.bodyOf(instance),
    layoutAliasOf: null,
    bindingScopesOf: (target, subject, visit) => target.kind === "body" && target.instance.body === selected.body
      && target.instance.bindings.kind === "instantiated" ? { kind: "complete", scopes: [scope, scope] }
      : verifier.bindingScopesOf(target, subject, visit) };
  assert.deepEqual(verifyBody(selectedVerifier, actualExecution), [], "the actual selected execution body passes the typed-body barrier");
  assert.deepEqual(verifyChapter(selectedVerifier, selectedPublication), [], "the canonical publication retains both template and selected execution once");
  const text = irTir.printTir(actualExecution);
  const parsed = irTir.parseTir(text);
  assert.equal(isDeepStrictEqual(parsed, { kind: "parsed", value: actualExecution }), true,
    "selected headers and their syntax references survive the one TIR codec");
  assert.equal(text.includes("TirParam("), false, "the superseded scalar parameter form is not emitted");
  const candidateVerifier = candidate => ({ ...selectedVerifier,
    module: { ...selectedPublication, bodies: selectedPublication.bodies.map(body => body === actualExecution ? candidate : body) },
    bodyOf: instance => instance.body === selected.body
      && types.artifactBindingsKey(instance.bindings) === types.artifactBindingsKey(selected.bindings) ? candidate : verifier.bodyOf(instance) });
  for (const mutate of [
    body => { body.params[0].parent = body.root.id; },
    body => { body.params[0].tsonic.local.body = moduleBody.body; },
    body => { body.params[0].tsonic.declaration = moduleBody.owner; },
    body => { body.params[0].tsonic.passing = "borrow-shared"; },
    body => { body.params[0].tsonic.role = "optional"; },
    body => { body.params[0].tsonic.storage = actualModule.completion; },
    body => { body.params[0] = body.params[1]; },
    body => { body.params.pop(); },
  ]) {
    const candidate = structuredClone(actualExecution);
    mutate(candidate);
    assert.equal(verifyBody(candidateVerifier(candidate), candidate).length > 0, true,
      "foreign, duplicate and mismatched selected headers are not admitted");
  }
  for (const missing of [true, false]) {
    const wrongSource = { ...selectedVerifier, nodeOf: reference => reference.kind === "item"
      && reference.value.owner === actualExecution.params[0].tsonic.declaration
      ? missing ? null : checked.tree : domain.nodeOf(reference) };
    assert.equal(verifyBody(wrongSource, actualExecution).some(violation => violation.rule === "parameter-order"), true,
      "a missing or foreign checked ITEM/header relation cannot be replaced by a globally present node");
  }
  const run = {
    selectedNativeFacts: snapshot.nativeFacts,
    interner,
    table: tableOf(),
    defs: {
      completionSelector: insertFixtureType(types, interner, { kind: "primitive", primitive: "int32" }),
      exceptionStorage: insertFixtureType(types, interner, { kind: "intrinsic", intrinsic: "unknown" }),
    },
    lowering: { maximumRecords: 100000 },
    verification: { maximumWork: 1000000 },
    declarationOf,
    bodyOwner: body => domain.bodyOf.get(body)?.owner ?? null,
    bodyOf: selectedVerifier.bodyOf,
  };
  const currentRun = { ...run, table: tableOf() };
  const unit = { request: { query: "mirBody", key: [actualExecution.body, types.artifactBindingsData(actualExecution.bindings)] },
    position: { kind: "result" } };
  assert.throws(() => wiring.lowerMir.lowerToMir(lowerMirStep.lowerMirDeps(currentRun, unit), actualFunction, [], [2]),
    /selected complete body instance/u, "production lowering does not accept the schema-level parametric template");
  const lower = limits => wiring.lowerMir.lowerToMir(lowerMirStep.lowerMirDeps({ ...currentRun, lowering: limits }, unit), actualExecution, [], [2]);
  const lowered = lower(run.lowering);
  assert.equal(lowered.kind, "ok", "the real typed function lowers without a handwritten graph");
  const mir = lowered.value;
  const mirContext = lowerMirStep.mirVerificationContext(currentRun, actualExecution, [2]);
  assert.equal(mirContext.selectedNativeFacts === snapshot.nativeFacts, true, "the caller forwards the same captured native facts record");
  assert.deepEqual(irMir.verifyMir(mir, mirContext), { kind: "complete", violations: [] });
  assert.equal(isDeepStrictEqual(irMir.parseMir(irMir.printMir(mir)), { kind: "parsed", value: mir }), true,
    "the actual current MIR graph roundtrips its canonical codec");
  assert.deepEqual(mir.entries.map(entry => entry.provided), [2], "the real execution entry keeps its provided count");
  assert.deepEqual(mir.locals.filter(local => local.role.kind === "parameter").map(local => local.source),
    actualFunction.params.map(parameter => parameter.tsonic.local));
  const records = mir.locals.length + mir.places.length + mir.constants.length + mir.blocks.length +
    mir.blocks.reduce((total, block) => total + block.statements.length, 0);
  assert.equal(lower({ maximumRecords: records }).kind, "ok", "exact graph size succeeds");
  for (const maximumRecords of [0, records - 1]) {
    const refused = lower({ maximumRecords });
    assert.equal(refused.kind, "refused", "the same producer refuses before publishing a partial graph");
    assert.equal(refused.diagnostics.length, 1);
    assert.equal(refused.diagnostics[0].code.kind, "host");
    assert.equal(refused.diagnostics[0].code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
  }
  assert.deepEqual(irMir.verifyMir(mir, { ...mirContext, limits: { maximumWork: 0 } }),
    { kind: "resource-limit", body: mir.body, dimension: "work", maximum: 0 });
  assert.equal(domain.nodeOf({ kind: "body", value: { body: functionBody.body, node: checked.tree.id } }), null,
    "a globally present node in another body's namespace is not accepted");
  assert.equal(domain.localExists({ body: moduleBody.body, local: functionBody.params[0].local }), false,
    "a parameter local is not a module-body local");
  for (const nested of [null, { ...actualFunction, body: moduleBody.body }, { ...actualFunction, owner: moduleBody.owner },
    { ...actualFunction, bindings: selected.bindings }]) {
    const invalidView = { ...verifier, bodyOf: instance => instance.body === functionBody.body ? nested : verifier.bodyOf(instance) };
    assert.equal(verifyBody(invalidView, actualModule).length > 0, true, "a nested parameter context must be its actual canonical parametric body");
  }
  for (const mutate of [
    parameter => { parameter.tsonic.local = null; },
    parameter => { parameter.tsonic.passing = null; },
    parameter => { parameter.tsonic.local.body = moduleBody.body; },
    parameter => { parameter.tsonic.local.local = functionBody.params[1].local; },
    parameter => { parameter.tsonic.passing = "borrow-shared"; },
    parameter => { parameter.name.tsonic.storage = actualModule.completion; },
  ]) {
    const changed = structuredClone(publication);
    mutate(changed.tree.root.statements.nodes[0].node.parameters.nodes[0]);
    const changedBodyOf = new Map(changed.bodies.map(body => [body.body, body]));
    const changedVerifier = { ...verifier, module: changed,
      bodyOf: instance => instance.bindings.kind === "parametric" ? changedBodyOf.get(instance.body) ?? null : null };
    const violations = verifyBody(changedVerifier, changedBodyOf.get(moduleBody.body));
    assert.equal(violations.some(violation => violation.rule === "binding-storage" || violation.rule === "parameter-order"), true,
      "nested parameter storage/formal rules remain enforced in the enclosing module body");
  }
});
