import assert from "node:assert/strict";
import { capturedCauses } from "./fixtures/captured-causes.mjs";
import { createHash } from "node:crypto";
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { Session } from "node:inspector";
import { basename, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inspect, isDeepStrictEqual } from "node:util";
import { after, before, test } from "node:test";
import { compareCaseValues } from "../host-cases/compare.mjs";
import { syntaxConstructorInputs } from "./fixtures/hir-syntax.mjs";
import { syntaxFieldMutations } from "./fixtures/syntax-field-mutations.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { checkDeclaredNullableWriteQualification } from "./fixtures/saved-reference-presence.mjs";
import { readyModuleRoot, readyModuleStatements } from "./fixtures/chapter-syntax.mjs";
import { typeParameterDeclaration } from "./fixtures/type-parameter-declarations.mjs";
import { accesses, interfaceSource } from "./fixtures/accessor-source.mjs";
import { checkCallShapedComputedDeclarationName } from "./fixtures/computed-declaration-name.mjs";
import { checkedIntegerLaw, nativeFactsFixture } from "./fixtures/native-facts.mjs";
import {
  available, bodyId, bodyScopeReader, checkerViews, checkedValue, completeScopes, emptyBindings, emptyCore, emptyModuleBody,
  emptyScope, emptyVerificationInput, header, memberScenario, moduleId, nodeList, origin, ownerId, selectedOperation, typedValue,
} from "./fixtures/tir-member-scenario.mjs";
import { productNames, sourceFiles } from "./fixtures/tir-owner-sources.mjs";
import { checkCoverage } from "../architecture/host/coverage.mjs";
import { parseSources } from "../architecture/host/import-graph.mjs";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const runtimeFiles = productNames.map(name => resolve(repository, `packages/host/dist/ir-tir/${name}.js`));
const profiler = new Session();
const post = (method, parameters = {}) => new Promise((accept, reject) => {
  profiler.post(method, parameters, (error, result) => error === null ? accept(result) : reject(error));
});
assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined, true, "the entire bank requires bounded aggregate admission");
profiler.connect();
await post("Debugger.enable");
await post("Profiler.enable");
await post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
const { admitFixtureTable } = await import("./fixtures/types-construction.mjs");
const { checkCompoundStaticAssignment, checkStaticUpdates, checkQualifiedStaticRead } = await import("./fixtures/typed-static-witnesses.mjs");
const { checkCommaSequence, checkCoalescingAssignment, checkOptionalEmbedding, checkLabelledTransfers, checkVoidOperand,
  checkTirAdmissionCuts, checkTirBodyAdmissionCuts, checkTirVerifierAdmissionCuts, tirFixtureAdmission,
  tirFixtureBodyVerifier, tirFixtureVerifier } = await import("./fixtures/typed-occurrence-witnesses.mjs");
let product;
let verifyBody;
let verifyChapter;
let admitFixtureRead;
let sameSyntaxFields;
let structureOf;

const readyStatement = node => ({ kind: "ready-statement", node });
const readyChapter = root => ({ kind: "ready-root", root });

test("authored accessor roles retain their actual Typed applications", async () => {
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const fixture = await loadFrontFixture();
  for (const [access, source] of accesses) {
    const input = analysisInput(fixture, "sdk-minimal", `${interfaceSource}\n${source}`, ["use"]);
    const checked = captureSourceBarrier(input);
    assert.equal(checked.kind, "ok");
    const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
    const reader = typed.value.verifierOf(input.snapshot.entryPoint);
    const [, callable] = reader.source.tree.statements.nodes;
    const body = reader.bodyOf({ body: callable.tsonic.body, bindings: { kind: "parametric" } });
    assert.ok(body);
    assert.deepEqual(product.verifyTir(reader, tirReadyReadAdmission(createAccount(input.limits.dataflow)))(body), {
      kind: "complete", violations: [],
    });
    const expression = body.root.statements.nodes[0].expression;
    const selection = (access === "read" ? expression : expression.left).tsonic.selection.decision;
    assert.deepEqual([selection.getter !== null, selection.setter !== null], [access !== "write", access !== "read"], access);
  }
});

test("an identity assertion carries the actual contextual tuple product without a second conversion", async () => {
  const fixture = await loadFrontFixture();
  const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
  const { verifyTir } = await import("../../packages/host/dist/ir-tir/index.js");
  const { verifyTupleAssertionProduct } = await import("../../packages/host/dist/ir-tir/verify-occurrences.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    function flip(flag: boolean): boolean { return !flag; }
    export function start(flag: boolean): readonly [boolean, true] {
      if (flag) { return <const>(([flip(flag), true])); }
      return <const>(([flip(flag), true]));
    }
  `);
  const native = input.snapshot.nativeFacts;
  const configured = { ...input, snapshot: { ...input.snapshot, nativeFacts: {
    ...native, carrierHolding: [...native.carrierHolding, { carrier: "tuple", holding: "in-place" }],
  } } };
  const checked = captureSourceBarrier(configured);
  assert.equal(checked.kind, "ok");
  const typed = typeSourceBarrier(configured, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const reader = typed.value.verifierOf(input.snapshot.entryPoint);
  const start = reader.source.tree.statements.nodes[1];
  const body = reader.bodyOf({ body: start.tsonic.body, bindings: { kind: "parametric" } });
  assert.deepEqual(verifyTir(reader, tirReadyReadAdmission(createAccount(input.limits.dataflow)))(body), { kind: "complete", violations: [] });
  const [branch, returned] = body.root.statements.nodes;
  const node = returned.expression;
  const peer = branch.thenStatement.statements.nodes[0].expression;
  const original = reader.nodeOf({ kind: "body", value: { body: body.body, node: node.id } });
  assert.equal(original === checked.value.checked.nodeOf({ kind: "body", value: { body: body.body, node: node.id } }), true);
  const outer = node.expression;
  const inner = outer.expression;
  const literal = inner.expression;
  assert.deepEqual([node.kind, outer.kind, inner.kind, literal.kind],
    ["TypeAssertionExpression", "ParenthesizedExpression", "ParenthesizedExpression", "ArrayLiteralExpression"]);
  const source = original.type.tsonic.type.value;
  const product = original.tsonic.views.contextual.value;
  assert.notEqual(source, product);
  assert.equal(node.type.tsonic.type, source);
  for (const value of [node, outer, inner, literal]) {
    assert.equal(value.tsonic.type, product);
    assert.deepEqual(value.tsonic.conversion, { kind: "identity" });
  }
  const wrongValue = { ...node, expression: { ...outer, expression: {
    ...inner, tsonic: { ...inner.tsonic, type: source, convertedType: source },
  } } };
  const wrongEndpoint = { ...node, tsonic: { ...node.tsonic, type: source } };
  const wrongAnnotation = { ...node, type: peer.type };
  const peerLiteral = peer.expression.expression.expression;
  assert.notEqual(peerLiteral.id, literal.id);
  assert.equal(peerLiteral.tsonic.type, product);
  assert.equal(peerLiteral.tsonic.convertedType, product);
  assert.deepEqual(peerLiteral.tsonic.conversion, { kind: "identity" });
  const crossedLiteral = { ...node, expression: { ...outer, expression: {
    ...inner, expression: { ...peerLiteral, parent: inner.id },
  } } };
  const verify = (candidate, account, types = reader.types, authored = original) => {
    const violations = [];
    const stop = verifyTupleAssertionProduct(candidate, authored, types, tirReadyReadAdmission(account),
      (rule, at) => violations.push([rule, at.id]));
    return { stop, violations };
  };
  const exact = createAccount({ maximumWork: 10, maximumResultEntries: 0 });
  assert.deepEqual(verify(node, exact), { stop: null, violations: [] });
  assert.deepEqual([InvocationAccount.stateOf(exact).work, InvocationAccount.stateOf(exact).entries], [10, 0]);
  for (const candidate of [wrongValue, wrongEndpoint, wrongAnnotation, crossedLiteral])
    assert.deepEqual(verify(candidate, createAccount(input.limits.dataflow)), {
      stop: null, violations: [["operation-type", node.id]],
    });

  const atWork = [[], [], [], [], [], ["source term"], ["contextual term"], ["assertion payload"],
    ["assertion operand", "outer payload"], ["outer operand", "inner payload"], ["inner operand", "literal payload"]];
  const actualTraces = [];
  for (let maximumWork = 0; maximumWork < atWork.length; maximumWork += 1) {
    const reads = [];
    const terms = reader.types.terms.slice();
    for (const [id, label] of [[source, "source term"], [product, "contextual term"]]) {
      const term = terms[id];
      Object.defineProperty(terms, id, { get() { reads.push(label); return term; } });
    }
    const observed = (row, child, label) => {
      const { tsonic } = row;
      return { ...row, get tsonic() { reads.push(label + " payload"); return tsonic; },
        get expression() { reads.push(label + " operand"); return child; } };
    };
    const terminalPayload = literal.tsonic;
    const terminal = { ...literal, get tsonic() { reads.push("literal payload"); return terminalPayload; } };
    const offered = observed(node, observed(outer, observed(inner, terminal, "inner"), "outer"), "assertion");
    const types = { ...reader.types, terms };
    const account = createAccount({ maximumWork, maximumResultEntries: 0 });
    const actual = verify(offered, account, types, maximumWork === 0
      ? { ...original, get tsonic() { assert.fail("checked assertion read before admission"); } } : original);
    assert.deepEqual(actual.violations, []);
    if (maximumWork === 10) assert.equal(actual.stop, null);
    else {
      assert.deepEqual(actual.stop, { kind: "resource-limit", dimension: "work", maximum: maximumWork });
      assert.equal(actual.stop === accountFailure(account), true);
      const readCount = reads.length;
      const retry = verify(offered, account, types);
      assert.equal(retry.stop === actual.stop, true);
      assert.deepEqual(retry.violations, []);
      assert.equal(reads.length, readCount);
    }
    assert.deepEqual([InvocationAccount.stateOf(account).work, InvocationAccount.stateOf(account).entries], [maximumWork, 0]);
    actualTraces.push({ maximumWork, reads });
  }
  const expectedTrace = [];
  assert.deepEqual(actualTraces, atWork.map((step, maximumWork) => {
    expectedTrace.push(...step);
    return { maximumWork, reads: expectedTrace.slice() };
  }));
});

test("an uncontextualized tuple spread literal verifies its actual checked product, not a same-width alternative", async () => {
  const fixture = await loadFrontFixture();
  const { createAccount, chargeWork } = await import("../../packages/host/dist/dataflow/index.js");
  const { verifyTir } = await import("../../packages/host/dist/ir-tir/index.js");
  const { verifyArrayConstruction } = await import("../../packages/host/dist/ir-tir/verify-occurrences.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    export function other(pair: readonly [boolean, boolean]): boolean { return true; }
    function take(left: boolean, right: boolean): boolean { return left && right; }
    export function start(flag: boolean): boolean { return take(...[flag, false]); }
  `);
  const nativeFacts = input.snapshot.nativeFacts;
  const configured = { ...input, snapshot: { ...input.snapshot, nativeFacts: {
    ...nativeFacts, carrierHolding: [...nativeFacts.carrierHolding, { carrier: "tuple", holding: "in-place" }],
  } } };
  const checked = captureSourceBarrier(configured);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const typed = typeSourceBarrier(configured, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const reader = typed.value.verifierOf(input.snapshot.entryPoint);
  const [other, , start] = reader.source.tree.statements.nodes;
  const body = reader.bodyOf({ body: start.tsonic.body, bindings: { kind: "parametric" } });
  assert.deepEqual(verifyTir(reader, tirReadyReadAdmission(createAccount(input.limits.dataflow)))(body), { kind: "complete", violations: [] });
  const node = body.root.statements.nodes[0].expression.arguments.nodes[0].expression;
  assert.equal(node.kind, "ArrayLiteralExpression");
  const original = reader.nodeOf({ kind: "body", value: { body: body.body, node: node.id } });
  const views = original.tsonic.value.views;
  assert.deepEqual(views.contextual, { kind: "available", value: null });
  assert.deepEqual(views.read, { kind: "available", value: node.tsonic.type });
  const otherType = other.parameters.nodes[0].tsonic.declaredType.value;
  const actual = reader.types.terms[node.tsonic.type];
  const alternative = reader.types.terms[otherType];
  assert.equal(actual.kind, "tuple");
  assert.deepEqual(alternative, { ...actual, readonly: true });
  assert.equal(actual.readonly, false);
  const { decision } = node.tsonic.construction;
  const offered = { ...node, tsonic: { ...node.tsonic, type: otherType, construction: {
    kind: "decided", decision: { ...decision, decision: { ...decision.decision, result: otherType } },
  } } };
  const violations = [];
  const instance = { body: body.body, bindings: body.bindings };
  assert.equal(verifyArrayConstruction(offered, original, instance, reader.types, reader.selectedNativeFacts, false,
    tirReadyReadAdmission(createAccount(input.limits.dataflow)), (rule, at) => violations.push([rule, at.id])), null);
  assert.deepEqual(violations, [["operation-type", node.id]]);

  const unready = { ...original, get tsonic() { assert.fail("checked literal read after refusal"); } };
  const account = createAccount({ maximumWork: 0, maximumResultEntries: 1 });
  const stop = chargeWork(account, 1);
  assert.notEqual(stop, null);
  assert.equal(verifyArrayConstruction(node, unready, instance, reader.types, reader.selectedNativeFacts, false,
    tirReadyReadAdmission(account), () => assert.fail("reported after refusal")) === stop, true);
});

test("TIR rejects the actual structural context as the product of an inferred tuple binding", async () => {
  const fixture = await loadFrontFixture();
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { verifyTir } = await import("../../packages/host/dist/ir-tir/index.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const base = analysisInput(fixture, "sdk-minimal", `
    export function start(flag: boolean): null { const [[absent, other]] = [[null, flag]]; return absent; }
  `);
  const nativeFacts = base.snapshot.nativeFacts;
  const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: {
    ...nativeFacts, carrierHolding: [...nativeFacts.carrierHolding, { carrier: "tuple", holding: "in-place" }],
  } } };
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const reader = typed.value.verifierOf(input.snapshot.entryPoint);
  const [start] = reader.source.tree.statements.nodes;
  const body = reader.bodyOf({ body: start.tsonic.body, bindings: { kind: "parametric" } });
  const verify = candidate => verifyTir(reader, tirReadyReadAdmission(createAccount(input.limits.dataflow)))(candidate);
  assert.deepEqual(verify(body), { kind: "complete", violations: [] });
  const [statement, returned] = body.root.statements.nodes;
  const list = statement.declarationList;
  const [binding] = list.declarations.nodes;
  const outer = binding.initializer;
  const [inner] = outer.elements.nodes;
  const original = reader.nodeOf({ kind: "body", value: { body: body.body, node: inner.id } });
  const { read, contextual } = original.tsonic.value.views;
  assert.equal(read.kind, "available");
  assert.equal(contextual.kind, "available");
  assert.equal(inner.tsonic.type, read.value);
  assert.notEqual(contextual.value, read.value);
  assert.equal(reader.types.terms[contextual.value].readonly, reader.types.terms[read.value].readonly);
  const { decision } = inner.tsonic.construction;
  const offered = { ...inner, tsonic: { ...inner.tsonic, type: contextual.value, convertedType: contextual.value,
    construction: { kind: "decided", decision: { ...decision, decision: { ...decision.decision, result: contextual.value } } },
  } };
  const result = verify({ ...body, root: { ...body.root, statements: { ...body.root.statements, nodes: [
    { ...statement, declarationList: { ...list, declarations: { ...list.declarations, nodes: [
      { ...binding, initializer: { ...outer, elements: { ...outer.elements, nodes: [offered] } } },
    ] } } }, returned,
  ] } } });
  assert.equal(result.kind, "complete");
  assert.equal(result.violations.some(row => row.rule === "operation-type" && row.site.node === inner.id
    && row.detail[0].value === "a fixed tuple literal requires its actual authored inventory and selected inline product"), true);
});

test("TIR field bindings read the independently checked destination and default at their paid occurrences", async () => {
  const fixture = await loadFrontFixture();
  const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
  const { verifyTir } = await import("../../packages/host/dist/ir-tir/index.js");
  const { verifyPatternBinding } = await import("../../packages/host/dist/ir-tir/verify-occurrences.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    function fallback(): boolean { return false; }
    export function read(box: { first?: boolean; second?: boolean; present: boolean }): boolean {
      const { first = fallback(), second = fallback(), present } = box;
      return first && second && present;
    }
  `);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const reader = typed.value.verifierOf(input.snapshot.entryPoint);
  const declaration = reader.source.tree.statements.nodes[1];
  const body = reader.bodyOf({ body: declaration.tsonic.body, bindings: { kind: "parametric" } });
  const [statement, returned] = body.root.statements.nodes;
  const candidate = statement.declarationList.declarations.nodes[0];
  const original = reader.nodeOf({ kind: "body", value: { body: body.body, node: candidate.id } });
  assert.equal(original === checked.value.checked.nodeOf({ kind: "body", value: { body: body.body, node: candidate.id } }), true);
  const [first, second, present] = candidate.name.elements.nodes;
  const [firstSource, secondSource] = original.name.elements.nodes;
  assert.equal(first.tsonic.role, "field-binding");
  assert.equal(second.tsonic.role, "field-binding");
  assert.equal(present.tsonic.role, "field-binding");
  assert.equal(first.tsonic.storage, second.tsonic.storage);
  assert.equal(first.tsonic.present, first.tsonic.storage);
  assert.equal(second.tsonic.present, second.tsonic.storage);
  assert.equal(present.tsonic.present, null);
  assert.deepEqual(present.initializer, { kind: "none" });
  assert.notEqual(first.tsonic.initializer, second.tsonic.initializer);
  assert.notEqual(firstSource.initializer.id, secondSource.initializer.id);
  assert.equal(checked.value.checked.bodies.get(first.tsonic.initializer).root === firstSource.initializer, true);
  assert.equal(checked.value.checked.bodies.get(second.tsonic.initializer).root === secondSource.initializer, true);
  const requests = [];
  const verifyBody = verifyTir({ ...reader, memberTableOf(instance, occurrence) {
    const table = reader.memberTableOf(instance, occurrence);
    requests.push([instance.body, instance.bindings.kind, occurrence.kind, occurrence.node, occurrence.ordinal, table?.inventory?.receiver]);
    return table;
  } }, tirReadyReadAdmission(createAccount(input.limits.dataflow)));
  assert.deepEqual(verifyBody(body), { kind: "complete", violations: [] });
  assert.deepEqual(requests, [first, second, present].map(element =>
    [body.body, "parametric", "selection", element.id, 0, candidate.name.tsonic.storage]));

  const withElements = (variable, nodes) => ({ ...variable,
    name: { ...variable.name, elements: { ...variable.name.elements, nodes } },
  });
  const verify = (offered, authored, types, account) => {
    const violations = [];
    const stop = verifyPatternBinding(offered, authored,
      node => reader.nodeOf({ kind: "body", value: { body: body.body, node } }) ?? undefined,
      types, tirReadyReadAdmission(account),
      (rule, site, detail) => violations.push([rule, site.id, detail]));
    return { stop, violations };
  };
  const qualified = (element, detail) => ["binding-storage", element.id, detail];
  for (const [crossed, detail] of [
    [{ ...first, tsonic: { ...first.tsonic, declaration: second.tsonic.declaration } },
      "a data-field binding retains its independently checked destination"],
    [{ ...first, initializer: second.initializer },
      "an authored default retains its actual independently placed expression"],
    [{ ...first, tsonic: { ...first.tsonic, present: null } },
      "the field read and selected native present value must fit the actual binding storage"],
  ]) {
    const offered = withElements(candidate, [crossed, second, present]);
    assert.deepEqual(verify(offered, original, reader.types, createAccount(input.limits.dataflow)),
      { stop: null, violations: [qualified(first, detail)] });
  }
  const list = statement.declarationList;
  const wrongDefault = withElements(candidate, [{ ...first, initializer: second.initializer }, second, present]);
  const badBody = { ...body, root: { ...body.root, statements: { ...body.root.statements, nodes: [
    { ...statement, declarationList: { ...list, declarations: { ...list.declarations, nodes: [wrongDefault] } } }, returned,
  ] } } };
  const rejected = verifyBody(badBody);
  assert.equal(rejected.kind, "complete");
  assert.equal(rejected.violations.some(row => row.rule === "binding-storage" && row.site.node === first.id
    && row.detail[0].value === "an authored default retains its actual independently placed expression"), true);

  const optional = first.tsonic.field.decision.read;
  assert.equal(optional, second.tsonic.field.decision.read);
  assert.equal(reader.types.terms[optional].kind, "optional");
  const booleanPair = reader.types.terms[optional].value;
  const pair = reader.types.terms[booleanPair];
  assert.equal(pair.kind, "union");
  assert.deepEqual(pair.members.map(type => reader.types.terms[type].value.value).sort(), [false, true]);
  for (const type of pair.members) assert.equal(reader.types.terms[type].base, first.tsonic.present);
  assert.equal(present.tsonic.field.decision.read, first.tsonic.present);
  const typeReads = [
    [optional, "optional-type"], [booleanPair, "boolean-pair"],
    [pair.members[0], "first-literal"], [pair.members[1], "second-literal"], [first.tsonic.present, "present-type"],
  ];
  const optionalPayloadReads = typeReads.slice(1).map(([, role]) => [role]);
  const admittedPair = index => ["typed-slot", "checked-slot", "typed-role", "destination", "storage", "checked-role", "default-kind"]
    .map(role => `${index}:${role}`);
  const traceAt = [
    [], admittedPair(0),
    ["0:field", "0:read", "optional-type"], ...optionalPayloadReads,
    admittedPair(1),
    ["1:field", "1:read", "optional-type"], ...optionalPayloadReads,
    admittedPair(2),
    ["2:field", "2:read", "present-type"],
  ];
  for (let maximumWork = 0; maximumWork <= traceAt.length; maximumWork += 1) {
    const reads = [];
    const observe = (vector, index, kind) => {
      const element = vector[index];
      const role = element.tsonic;
      const member = kind === "typed" ? role.field : null;
      const payload = member === null ? role : {
        ...role,
        get declaration() { reads.push(`${index}:destination`); return role.declaration; },
        get storage() { reads.push(`${index}:storage`); return role.storage; },
        get field() {
          reads.push(`${index}:field`);
          return { ...member, decision: { ...member.decision, get read() {
            reads.push(`${index}:read`);
            return member.decision.read;
          } } };
        },
      };
      const initializer = kind === "checked" ? element.initializer : { ...element.initializer,
        get kind() { reads.push(`${index}:default-kind`); return element.initializer.kind; },
      };
      return { ...element, initializer, get tsonic() { reads.push(`${index}:${kind}-role`); return payload; } };
    };
    const slots = (nodes, kind) => {
      const observed = nodes.map((_, index) => observe(nodes, index, kind));
      const reached = observed.slice();
      for (const [index, element] of observed.entries())
        Object.defineProperty(reached, index, { get() { reads.push(`${index}:${kind}-slot`); return element; } });
      return reached;
    };
    const offered = withElements(candidate, slots(candidate.name.elements.nodes, "typed"));
    const authored = withElements(original, slots(original.name.elements.nodes, "checked"));
    const terms = reader.types.terms.slice();
    for (const [type, role] of typeReads)
      Object.defineProperty(terms, type, { get() { reads.push(role); return reader.types.terms[type]; } });
    const account = createAccount({ maximumWork, maximumResultEntries: 0 });
    const types = { ...reader.types, terms };
    const result = verify(offered, authored, types, account);
    const expected = traceAt.slice(0, maximumWork).flat();
    assert.deepEqual(reads, expected, `read prefix at work cap ${maximumWork}`);
    assert.deepEqual(result.violations, []);
    assert.equal(InvocationAccount.stateOf(account).work, maximumWork);
    assert.equal(InvocationAccount.stateOf(account).entries, 0);
    if (maximumWork === traceAt.length) assert.equal(result.stop, null);
    else {
      assert.deepEqual(result.stop, { kind: "resource-limit", dimension: "work", maximum: maximumWork });
      assert.equal(result.stop === accountFailure(account), true);
      assert.equal(verify(offered, authored, types, account).stop === result.stop, true);
      assert.deepEqual(reads, expected, `retained refusal at work cap ${maximumWork}`);
    }
  }
});

test("TIR checks class actions against the original member order and independently placed bodies", async () => {
  const fixture = await loadFrontFixture();
  const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const { verifyClassDeclaration } = await import("../../packages/host/dist/ir-tir/verify-class.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal",
    "class Base<T> { constructor(value:T) {} } class Counter extends Base<boolean> { static flag:boolean=false; static {Counter.flag=true;} " +
    "ordinary:boolean=true; method(value:boolean):boolean{return value;} } export function run():boolean{return Counter.flag;}", ["run"]);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const module = input.snapshot.entryPoint;
  const reader = typed.value.verifierOf(module);
  const [baseSource, original] = reader.source.tree.statements.nodes;
  const [base, node] = readyModuleStatements(readyModuleRoot(typed.value.modules.get(module).tree));
  const bindings = { kind: "parametric" };
  const verify = (candidate, context = reader, checkedClass = original) => {
    const violations = [];
    const stop = verifyClassDeclaration(context, candidate, checkedClass, bindings,
      tirReadyReadAdmission(createAccount(input.limits.dataflow)), (rule, at) => violations.push([rule, at.id]));
    assert.equal(stop, null);
    return violations;
  };
  assert.deepEqual(verify(node), []);
  assert.deepEqual(verify(base, reader, baseSource), []);
  const constructor = base.members.nodes[0];
  const owned = reader.bodyOf({ body: constructor.tsonic.template.body, bindings });
  const signature = reader.types.signatures[owned.signature];
  assert.equal(signature.typeParameters[0].declaration, baseSource.tsonic.parameters[0].declaration);
  assert.deepEqual(verify(base, { ...reader, types: { ...reader.types, signatures: reader.types.signatures.map(row =>
    row === signature ? { ...row, typeParameters: [] } : row) } }, baseSource), [["nested-template-identity", constructor.id]]);
  const [field, block, instance, method] = node.members.nodes;
  assert.deepEqual(verify({ ...node, members: { ...node.members, nodes: [block, field, instance, method] } }),
    [["authored-node-ids-preserved", node.id], ["authored-node-ids-preserved", node.id]]);
  assert.deepEqual(verify(node, { ...reader, bodyOf: instance => instance.body === field.tsonic.initializer
    ? reader.bodyOf({ body: block.tsonic.template.body, bindings }) : reader.bodyOf(instance) }),
  [["nested-template-identity", field.id]]);
  assert.deepEqual(verify({ ...node, members: { ...node.members, nodes: [field, block,
    { ...instance, initializer: { ...instance.initializer } }, { ...method, body: { ...method.body } }] } }),
  [["nested-template-identity", instance.id], ["nested-template-identity", method.id]]);
  assert.deepEqual(verify({ ...node, members: { ...node.members, nodes: [field, block, instance,
    { ...method, parameters: { ...method.parameters, nodes: [{ ...method.parameters.nodes[0] }] } }] } }),
  [["nested-template-identity", method.id]]);
  const cold = createAccount({ maximumWork: 0, maximumResultEntries: 0 });
  const unread = { ...node, get members() { return assert.fail("an unadmitted class must not read members"); } };
  const run = () => verifyClassDeclaration(reader, unread, original, bindings, tirReadyReadAdmission(cold),
    () => assert.fail("a resource stop has no verifier findings"));
  const stopped = run();
  assert.equal(stopped, accountFailure(cold));
  assert.notEqual(stopped, null);
  assert.equal(run(), stopped);
});

test("TIR verifies interface header type bindings independently of the candidate's valid type table", async () => {
  const fixture = await loadFrontFixture();
  const { createAccount, chargeWork } = await import("../../packages/host/dist/dataflow/index.js");
  const { verifyTir, verifyTirModule } = await import("../../packages/host/dist/ir-tir/index.js");
  const { verifyInterfaceInstance } = await import("../../packages/host/dist/ir-tir/verify-interface.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    export interface Left<T> { first: T; }
    export interface Left<T> { second: T; }
    export interface Right<V> { one: V; }
    export interface Right<V> { two: V; }
    export interface Single<X> { only: X; }
    export type Concrete = Left<boolean>;
    export function outer<T, U>(value: T): T {
      interface Pair<A> { first: T; }
      interface Pair<A> { second: A; third: U; }
      return value;
    }
  `);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, checked.value, account);
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const module = input.snapshot.entryPoint;
  const chapter = typed.value.modules.get(module);
  const reader = typed.value.verifierOf(module);
  const [left, , right, , single, concrete] = readyModuleStatements(readyModuleRoot(chapter.tree));
  const verify = () => verifyTirModule(reader, chapter, tirReadyReadAdmission(account));
  const body = reader.bodyOf({ body: reader.source.tree.tsonic.body, bindings: { kind: "parametric" } });
  const verifyBody = verifyTir(reader, tirReadyReadAdmission(account));
  assert.deepEqual(verify(), { kind: "complete", violations: [] });
  assert.deepEqual(verifyBody(body), { kind: "complete", violations: [] });
  const expected = node => ({ rule: "interface-instance-exact", site: { kind: "node", module, node: node.id },
    detail: [{ kind: "text", value: "interface header must retain its actual checked nominal instance and rigid arguments" }] });
  for (const [node, offered] of [[left, right.tsonic.type], [left, concrete.tsonic.type], [single, left.tsonic.type]]) {
    const original = node.tsonic;
    node.tsonic = { ...original, type: offered };
    try {
      assert.deepEqual(verify(), { kind: "complete", violations: [expected(node)] });
      assert.deepEqual(verifyBody(body), { kind: "complete", violations: [expected(node)] });
    }
    finally { node.tsonic = original; }
  }
  const authored = reader.source.tree.statements.nodes[0];
  const originalStop = chargeWork(createAccount({ maximumWork: 0, maximumResultEntries: 10 }));
  assert.ok(originalStop);
  const denied = verifyInterfaceInstance({ ...reader, nominalOf: () => assert.fail("refused nominal authority is unread") },
    left, authored, request => request.kind === "source-declaration" ? originalStop : null,
    () => assert.fail("an original stop is not a type violation"));
  assert.equal(denied === originalStop, true);
  const outer = reader.source.bodies.find(candidate => candidate.root.kind === "Block");
  const nested = reader.bodyOf({ body: outer.body, bindings: { kind: "parametric" } });
  assert.deepEqual(verifyBody(nested), { kind: "complete", violations: [] });
  const originalPair = outer.root.statements.nodes[0];
  const firstPair = nested.root.statements.nodes[0];
  const pairNominal = reader.nominalOf(originalPair.tsonic.definition);
  assert.deepEqual(pairNominal.slots.map(slot => slot.scope), ["outer", "outer", "local"]);
  const pair = reader.types.terms[firstPair.tsonic.type];
  const captures = reader.declarationOf(originalPair.tsonic.definition).scope.capturedParameters;
  assert.deepEqual(pair.arguments.slice(0, 2).map(argument => reader.types.terms[argument]), captures.map(parameter => ({ kind: "param", parameter })));
  const violations = [];
  const otherScope = reader.declarationOf(single.tsonic.definition);
  assert.equal(verifyInterfaceInstance({ ...reader, declarationOf: () => otherScope }, firstPair, originalPair, () => null,
    (rule, node, detail) => violations.push([rule, node.id, detail])), null);
  assert.deepEqual(violations, [["interface-instance-exact", firstPair.id, expected(firstPair).detail[0].value]]);
  let reached = 0;
  const interrupted = verifyInterfaceInstance({ ...reader, declarationOf: () => assert.fail("refused captured scope is unread") },
    firstPair, originalPair, request => request.kind === "source-declaration" && ++reached === 2 ? originalStop : null,
    () => assert.fail("an original stop is not a type violation"));
  assert.equal(interrupted === originalStop && reached === 2, true);
});

function writeValueEvidence(path, root) {
  const output = openSync(path, "wx");
  const options = { depth: 0, maxArrayLength: null, maxStringLength: null, breakLength: Infinity,
    compact: true, colors: false, showHidden: true, customInspect: false, getters: false };
  let buffer = "";
  const append = text => {
    buffer += text;
    if (buffer.length >= 65536) { writeFileSync(output, buffer); buffer = ""; }
  };
  try {
    if (root === null || typeof root !== "object") append(`${inspect(root, options)}\n`);
    else {
      const values = [root];
      const identities = new Map([[root, 0]]);
      for (let position = 0; position < values.length; position++) {
        const value = values[position];
        append(`Object #${position} = ${inspect(value, options)}\n`);
        const properties = Object.getOwnPropertyDescriptors(value);
        for (const key of Reflect.ownKeys(properties)) {
          const property = properties[key];
          if (!Object.hasOwn(property, "value")) continue;
          const child = property.value;
          if (child === null || typeof child !== "object") continue;
          let target = identities.get(child);
          if (target === undefined) {
            target = values.length;
            identities.set(child, target);
            values.push(child);
          }
          append(`  #${position}[${inspect(key, options)}] -> Object #${target}\n`);
        }
      }
    }
    if (buffer.length !== 0) writeFileSync(output, buffer);
  } finally { closeSync(output); }
}

function assertCompleteValue(actual, expected, message = "complete value comparison", compare = isDeepStrictEqual) {
  if (compare(actual, expected) === true) return;
  const admission = JSON.parse(process.env.TSONIC_TEST_ADMISSION);
  const evidence = resolve(repository, ".temp/test-runs", admission.unit);
  mkdirSync(evidence, { recursive: true });
  const directory = mkdtempSync(resolve(evidence, "ir-tir-comparison-"));
  const actualPath = resolve(directory, "actual.txt");
  const expectedPath = resolve(directory, "expected.txt");
  writeValueEvidence(actualPath, actual);
  writeValueEvidence(expectedPath, expected);
  assert.fail(`${String(message).slice(0, 180)}; complete actual: ${actualPath}; complete expected: ${expectedPath}`);
}


before(async () => {
  product = await import("../../packages/host/dist/ir-tir/index.js");
  verifyBody = await tirFixtureBodyVerifier(product.verifyTir);
  verifyChapter = await tirFixtureVerifier(product.verifyTirModule);
  admitFixtureRead = await tirFixtureAdmission();
  ({ sameSyntaxFields } = await import("../../packages/host/dist/ir-tir/syntax-compare.js"));
  const { inspectTirStructure } = await import("../../packages/host/dist/ir-tir/verify-occurrences.js");
  const { createTirVisitPlans } = await import("../../packages/host/dist/ir-tir/visit-model.js");
  structureOf = body => inspectTirStructure(body, createTirVisitPlans(), new Set());
});

await import("./source-add-composed.test.mjs");
await import("./source-semantic-queries.test.mjs");
test("native compound static assignment reads the selected cell before a same-cell RHS store", checkCompoundStaticAssignment);
test("direct static updates return the old or new native value and store only on success", checkStaticUpdates);
test("authored comma sequences preserve ordered effects and forward only the right value", checkCommaSequence);
test("a selected callable reads the actual initialized module static through its source binding", checkQualifiedStaticRead);
test("native local coalescing assignment distinguishes absence from false and retains one optional carrier", checkCoalescingAssignment);
test("Evaluate consumes the selected optional embedding without changing a native payload", checkOptionalEmbedding);
test("a nullable reference assignment requires the actual checked destination, not a same-carrier formal", checkDeclaredNullableWriteQualification);
test("labelled native transfers retain their actual lexical targets across nested controls", checkLabelledTransfers);
test("the authored void operator evaluates its operand once and returns native absence only when used", checkVoidOperand);
function typeEvidence(category) {
  return { type: 0, component: { kind: "body", value: { body: bodyId, node: 0 } }, category,
    numeric: null, sum: null, nominal: null, pointer: null };
}

const replaceScopeInventory = (input, scopes) => {
  const knownTarget = input.bindingScopesOf;
  input.bindingScopesOf = (...request) => {
    const actual = knownTarget(...request);
    return actual.kind !== "complete" || actual.scopes === null ? actual : completeScopes(scopes);
  };
};
const bodyScopes = (input, body) => {
  const result = input.bindingScopesOf({ kind: "body", instance: { body: body.body, bindings: body.bindings } }, body, null);
  assert.equal(result.kind, "complete");
  const scopes = result.scopes;
  assert.equal(Array.isArray(scopes), true, "the authored fixture has an actual scope inventory for this complete instance");
  return scopes;
};

function typeAliasModuleScenario(ready = false) {
  const definition = "D[M[P[p];m];Alias]";
  const declaration = { kind: "definition", definition };
  const name = { ...header(2, 1), kind: "Identifier", text: "Alias",
    tsonic: { role: "declaration-name", declaration, storage: null } };
  const keyword = { ...header(3, 1), kind: "StringKeyword", tsonic: { type: 0, declarations: [] } };
  const alias = { ...header(1, 0), kind: "TypeAliasDeclaration", modifiers: null, name, typeParameters: null, type: keyword,
    tsonic: { definition, parameters: [], type: 0 } };
  const end = { ...header(4, 0), kind: "EndOfFile", tsonic: null };
  const sourceName = { ...header(2, 1), kind: "Identifier", text: "Alias",
    tsonic: { core: emptyCore(), role: "declaration-name", declaration } };
  const sourceKeyword = { ...header(3, 1), kind: "StringKeyword",
    tsonic: { core: emptyCore(), type: available(0), referencedDefinitions: [] } };
  const sourceAlias = { ...header(1, 0), kind: "TypeAliasDeclaration", modifiers: null, name: sourceName,
    typeParameters: null, type: sourceKeyword, tsonic: { core: emptyCore(), parent: ownerId, attributes: [],
      memory: available(null), definition, parameters: [], type: available(0) } };
  const sourceEnd = { ...header(4, 0), kind: "EndOfFile", tsonic: null };
  const sourceTree = { ...header(0), kind: "SourceFile", statements: nodeList([sourceAlias]), endOfFileToken: sourceEnd,
    languageVariant: "Standard", scriptKind: "TS", commentDirectives: [], pragmas: [], checkJsDirective: null,
    tsonic: { core: emptyCore(), parent: null, attributes: [], memory: available(null), definition: ownerId, body: bodyId } };
  const body = emptyModuleBody();
  body.root.statements = nodeList([readyStatement(alias)]);
  body.root.endOfFileToken = end;
  const input = emptyVerificationInput(body, [sourceAlias, sourceName, sourceKeyword, sourceEnd]);
  input.source.tree = sourceTree;
  input.source.bodies[0].root = sourceTree;
  input.source.items.push({ definition, node: 1 });
  if (!ready) {
    input.module.tree = { kind: "checked-root", root: sourceTree };
    input.module.bodies.length = 0;
    input.bodyOf = () => null;
  }
  const nodes = new Map([sourceTree, sourceAlias, sourceName, sourceKeyword, sourceEnd].map(node => [node.id, node]));
  const queries = [];
  const scopes = [];
  const bodyScopesOf = input.bindingScopesOf;
  input.bindingScopesOf = (target, subject, visit) => {
    queries.push(structuredClone(target));
    return target.kind === "module" ? completeScopes(target.module === moduleId ? scopes : null) : bodyScopesOf(target, subject, visit);
  };
  input.declarationOf = selected => selected === definition || selected === ownerId
    ? { scope: emptyScope(), parameterCount: 0, endpoints: [] } : null;
  input.nodeOf = reference => (reference.kind === "body" ? reference.value.body === bodyId
    : reference.value.owner === definition || reference.value.owner === ownerId) ? nodes.get(reference.value.node) ?? null : null;
  return { input, module: input.module, body, alias, keyword, definition, queries, scopes };
}

const bodyViolation = (rule, detail, body = bodyId) => ({ rule, site: { kind: "body", body }, detail: [{ kind: "text", value: detail }] });
const nodeViolation = (rule, node, detail) => ({ rule, site: { kind: "node", module: moduleId, node },
  detail: [{ kind: "text", value: detail }] });

// A decided closure with one row per captured local, each with the same logical capture.
function closureDecisionOf(carrier, locals, mode = "captured-location") {
  return { kind: "decided", decision: { carrier, captures: locals.map(local => ({ local, capture: mode })), execution: { kind: "pure" } } };
}

// The rows of a typed body: each captured local with its logical capture.
const bodyRows = (locals, mode = "captured-location") => locals.map(local => ({ local, capture: mode }));

function genericFunctionScenario(nodes = { callable: 2, typeParameter: 3, typeName: 4, parameter: 5,
  parameterName: 6, block: 7, return: 8, value: 9, end: 10 }) {
  const definition = "D[M[P[p];m];f]";
  const functionBody = `B[${definition};function;0]`;
  const typeDefinition = "D[M[P[p];m];f/T]";
  const valueDefinition = "D[M[P[p];m];f/v]";
  const parameter = { declaration: typeDefinition, constraint: null, default: null };
  const scope = { ...emptyScope(), methodParameters: [typeDefinition] };
  const rigid = () => ({ ...emptyBindings(), methodBindings: [{ kind: "rigid", parameter: typeDefinition }] });
  const bound = type => ({ ...emptyBindings(), methodBindings: [{ kind: "bound", parameter: typeDefinition, type }] });
  const local = { body: functionBody, local: 0 };
  const declaration = { kind: "local", local };
  const localSource = { kind: "item", value: { owner: valueDefinition, node: nodes.parameter } };
  const endpoint = { declaration: definition, role: "api-body", signature: 1, body: functionBody };
  const template = () => ({ body: functionBody, lexicalBindings: rigid(), dependence: "binding-dependent" });
  const typedFunction = storage => {
    const typeName = { ...header(nodes.typeName, nodes.typeParameter), kind: "Identifier", text: "T",
      tsonic: { role: "type-name", type: 1, declarations: [typeDefinition] } };
    const typeNode = { ...header(nodes.typeParameter, nodes.callable), kind: "TypeParameter", modifiers: null, name: typeName,
      constraint: null, expression: null, defaultType: null, tsonic: { parameter } };
    const valueName = { ...header(nodes.parameterName, nodes.parameter), kind: "Identifier", text: "v",
      tsonic: { role: "declaration-name", declaration, storage } };
    const valueParameter = { ...header(nodes.parameter, nodes.callable), kind: "Parameter", modifiers: null, dotDotDotToken: null,
      name: valueName, questionToken: null, type: null, initializer: { kind: "none" },
      tsonic: { declaration: valueDefinition, local, storage, passing: "by-value", initializer: null, role: "required" } };
    const value = { ...header(nodes.value, nodes.return), kind: "Identifier", text: "v",
      tsonic: { ...typedValue(storage), role: "value", resolution: { kind: "local", local } } };
    const statement = { ...header(nodes.return, nodes.block), kind: "ReturnStatement", expression: value, tsonic: null };
    const block = { ...header(nodes.block, nodes.callable), kind: "Block", statements: nodeList([statement]), multiLine: false, tsonic: null };
    return { ...header(nodes.callable, 1), kind: "FunctionExpression", modifiers: null, typeParameters: nodeList([typeNode]),
      parameters: nodeList([valueParameter]), type: null, fullSignature: null, asteriskToken: null, body: block,
      name: null, tsonic: { ...typedValue(4), callable: { definition, parameters: [parameter], signatures: [endpoint],
        template: template(), attributes: [] }, closure: closureDecisionOf(4, []) } };
  };
  const checkedTypeName = { ...header(nodes.typeName, nodes.typeParameter), kind: "Identifier", text: "T",
    tsonic: { core: emptyCore(), role: "type-name", resolution: { kind: "declarations", definitions: [typeDefinition] } } };
  const checkedType = { ...header(nodes.typeParameter, nodes.callable), kind: "TypeParameter", modifiers: null, name: checkedTypeName,
    constraint: null, expression: null, defaultType: null, tsonic: { core: emptyCore(), parent: definition,
      attributes: [], memory: available(null), definition: typeDefinition, parameter } };
  const checkedValueName = { ...header(nodes.parameterName, nodes.parameter), kind: "Identifier", text: "v",
    tsonic: { core: emptyCore(), role: "declaration-name", declaration } };
  const checkedParameter = { ...header(nodes.parameter, nodes.callable), kind: "Parameter", modifiers: null, dotDotDotToken: null,
    name: checkedValueName, questionToken: null, type: null, initializer: null,
    tsonic: { core: emptyCore(), parent: definition, attributes: [], memory: available(null), declaration,
      declaredType: available(1), inferredTypeBound: null, initializer: null } };
  const checkedValueNode = { ...header(nodes.value, nodes.return), kind: "Identifier", text: "v",
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(1), resolution: { kind: "local", local } } };
  const checkedReturn = { ...header(nodes.return, nodes.block), kind: "ReturnStatement", expression: checkedValueNode, tsonic: null };
  const checkedBlock = { ...header(nodes.block, nodes.callable), kind: "Block", statements: nodeList([checkedReturn]), multiLine: false, tsonic: null };
  const checkedFunction = { ...header(nodes.callable, 1), kind: "FunctionExpression", modifiers: null,
    typeParameters: nodeList([checkedType]), parameters: nodeList([checkedParameter]), type: null, fullSignature: null,
    asteriskToken: null, body: checkedBlock, name: null,
    tsonic: { core: emptyCore(), ...checkedValue(4), parent: "D[M[P[p];m];]", attributes: [], definition,
      parameters: [parameter], signatures: [endpoint], body: functionBody, captures: [] } };
  const outer = emptyModuleBody();
  const functionTemplate = { ...emptyModuleBody(), body: functionBody, owner: definition, lexicalBindings: rigid(),
    dependence: "binding-dependent", signature: 1, completion: 1, root: typedFunction(1),
    params: [],
    locals: [{ id: 0, declaration: localSource, name: "v", role: "parameter", storage: 1, capturedFrom: null, mutable: true }] };
  functionTemplate.params = functionTemplate.root.parameters.nodes;
  const instances = [2, 3].map(storage => {
    const root = typedFunction(storage);
    return { ...functionTemplate, bindings: { kind: "instantiated", bindings: bound(storage) },
      lexicalBindings: bound(storage), signature: storage, completion: storage, root,
      params: root.parameters.nodes, locals: [{ ...functionTemplate.locals[0], storage }] };
  });
  outer.root.statements = nodeList([readyStatement({ ...header(1, 0), kind: "ExpressionStatement", expression: functionTemplate.root, tsonic: null })]);
  outer.root.endOfFileToken = { ...header(nodes.end, 0), kind: "EndOfFile", tsonic: null };
  outer.nestedBodies = [functionBody];
  const initial = emptyVerificationInput(outer);
  const checkedRoot = initial.source.tree;
  checkedRoot.statements = nodeList([{ ...header(1, 0), kind: "ExpressionStatement", expression: checkedFunction, tsonic: null }]);
  checkedRoot.endOfFileToken = { ...header(nodes.end, 0), kind: "EndOfFile", tsonic: null };
  const originalFunction = { body: functionBody, owner: definition,
    params: [{ local: 0, declaration: valueDefinition, role: "required", passing: "by-value", initializer: null }],
    locals: [{ id: 0, declaration: localSource, name: "v", role: "parameter", checkerSlot: available(1),
      capturedFrom: null, mutable: true }], root: checkedFunction, captures: [], scopes: [],
    reachesEnd: null, suspension: null, candidateLists: [], nestedBodies: [] };
  initial.source.bodies[0].nestedBodies = [functionBody];
  initial.source.bodies.push(originalFunction);
  initial.source.items.push({ definition, node: nodes.callable }, { definition: typeDefinition, node: nodes.typeParameter },
    { definition: valueDefinition, node: nodes.parameter });
  const module = { module: moduleId, tree: readyChapter(outer.root), bodies: [outer, functionTemplate, ...instances] };
  const signature = (id, type, typeParameters) => ({ id, declaration: definition,
    owner: { kind: "body", value: { body: functionBody, node: nodes.callable } }, composition: null, kind: "call", typeParameters,
    receiver: null, parameters: [{ declaration: valueDefinition, kind: "required", type, passing: "by-value", initializer: null, acceptsOmission: false }], result: type });
  const types = { terms: [{ kind: "intrinsic", intrinsic: "unknown" }, { kind: "param", parameter: typeDefinition },
    { kind: "string" }, { kind: "primitive", primitive: "int32" }, { kind: "callable", calls: [1], constructs: [] }],
  signatures: [initial.types.signatures[0], signature(1, 1, [parameter]), signature(2, 2, []), signature(3, 3, [])] };
  const declarations = new Map([[ownerId, { scope: emptyScope(), parameterCount: 0, endpoints: [] }],
    [definition, { scope, parameterCount: 1, endpoints: [endpoint] }],
    [typeDefinition, { scope, parameterCount: 0, endpoints: [] }], [valueDefinition, { scope, parameterCount: 0, endpoints: [] }]]);
  const functionNodes = new Map([checkedFunction, checkedType, checkedTypeName, checkedParameter,
    checkedValueName, checkedBlock, checkedReturn, checkedValueNode].map(node => [node.id, node]));
  const outerBodyNodes = new Map([[0, checkedRoot], [1, checkedRoot.statements.nodes[0]], [nodes.end, checkedRoot.endOfFileToken]]);
  const outerNodes = new Map([...outerBodyNodes, ...functionNodes]);
  const bodyNodes = new Map([[bodyId, outerBodyNodes], [functionBody, functionNodes]]);
  const itemNodes = new Map([[ownerId, outerBodyNodes],
    [definition, new Map([checkedFunction, checkedBlock, checkedReturn, checkedValueNode].map(node => [node.id, node]))],
    [typeDefinition, new Map([checkedType, checkedTypeName].map(node => [node.id, node]))],
    [valueDefinition, new Map([checkedParameter, checkedValueName].map(node => [node.id, node]))]]);
  const scopes = new Map([[outer, [emptyScope(), emptyScope()]], [functionTemplate, [scope, scope]],
    ...instances.map(body => [body, [scope, scope, scope]])]);
  const scopeReaders = new Map([...scopes].map(([body, inventory]) => [body, bodyScopeReader(body, inventory)]));
  const inputFor = selected => ({ source: initial.source, module, types, bindingScopesOf: scopeReaders.get(selected), layoutAliasOf: null, diagnostics: [],
    selectedNativeFacts: nativeFactsFixture(),
    checkedBodyOf: identity => ({ kind: "complete", value: initial.source.bodies.find(row => row.body === identity) ?? null }),
    declarationOf: selectedDefinition => declarations.get(selectedDefinition) ?? null,
    declarationSourceOf: selectedDefinition => {
      const entry = initial.source.items.find(item => item.definition === selectedDefinition);
      return entry === undefined ? null : { kind: "item", value: { owner: entry.definition, node: entry.node } };
    },
    staticStorageOf: () => null,
    memberTableOf: () => { throw new Error("unexpected generic-function member lookup"); },
    bodyOf: instance => module.bodies.find(body => body.body === instance.body && compareCaseValues(body.bindings, instance.bindings)) ?? null,
    nominalOf: () => null,
    nodeOf: reference => reference.kind === "body" ? bodyNodes.get(reference.value.body)?.get(reference.value.node) ?? null
      : itemNodes.get(reference.value.owner)?.get(reference.value.node) ?? null,
    localExists: reference => reference.body === functionBody && reference.local === 0 });
  return { outer, functionTemplate, instances, inputFor, originalFunction, definition, functionBody, typeDefinition,
    valueDefinition, scope, types, declarations, checkedFunction, functionNodes, outerNodes, outerBodyNodes,
    itemNodes, module, nodes };
}

function bindingPatternScenario(includeHole) {
  const block = includeHole ? 10 : 9;
  const fixture = genericFunctionScenario({ callable: 2, typeParameter: 3, typeName: 4, parameter: 5,
    parameterName: 6, block, return: block + 1, value: block + 2, end: block + 3 });
  const body = fixture.functionTemplate;
  fixture.module.bodies = [fixture.outer, body];
  const bindingId = includeHole ? 8 : 7;
  const nameId = bindingId + 1;
  const local = { body: fixture.functionBody, local: 1 };
  const declaration = { kind: "local", local };
  const name = { ...header(nameId, bindingId), kind: "Identifier", text: "v",
    tsonic: { role: "declaration-name", declaration, storage: 1 } };
  const sourceName = { ...header(nameId, bindingId), kind: "Identifier", text: "v",
    tsonic: { core: emptyCore(), role: "declaration-name", declaration } };
  const binding = { ...header(bindingId, 6), kind: "BindingElement", dotDotDotToken: null, propertyName: null,
    name, initializer: { kind: "none" }, tsonic: { declaration, storage: 1, initializer: null, role: "binding" } };
  const sourceBinding = { ...header(bindingId, 6), kind: "BindingElement", dotDotDotToken: null, propertyName: null,
    name: sourceName, initializer: null, tsonic: { core: emptyCore(), declaration, declaredType: available(1) } };
  const hole = { ...header(7, 6), kind: "BindingElement", dotDotDotToken: null, propertyName: null,
    name: null, initializer: { kind: "none" }, tsonic: { role: "hole" } };
  const sourceHole = { ...header(7, 6), kind: "BindingElement", dotDotDotToken: null, propertyName: null,
    name: null, initializer: null, tsonic: { core: emptyCore(), declaration: null, declaredType: available(null) } };
  const pattern = { ...header(6, 5), kind: "ArrayBindingPattern", elements: nodeList(includeHole ? [hole, binding] : [binding]),
    tsonic: { storage: 5 } };
  const sourcePattern = { ...header(6, 5), kind: "ArrayBindingPattern",
    elements: nodeList(includeHole ? [sourceHole, sourceBinding] : [sourceBinding]),
    tsonic: { core: emptyCore(), declaration: null, declaredType: available(5) } };
  const parameter = body.root.parameters.nodes[0];
  const sourceParameter = fixture.checkedFunction.parameters.nodes[0];
  parameter.name = pattern;
  parameter.tsonic.storage = 5;
  sourceParameter.name = sourcePattern;
  sourceParameter.tsonic.declaredType = available(5);
  body.params[0].tsonic.storage = 5;
  body.locals[0].storage = 5;
  fixture.originalFunction.locals[0].checkerSlot = available(5);
  const occurrence = { kind: "body", value: { body: fixture.functionBody, node: nameId } };
  body.locals.push({ id: 1, declaration: occurrence, name: "v", role: "binding", storage: 1,
    capturedFrom: null, mutable: true });
  fixture.originalFunction.locals.push({ id: 1, declaration: occurrence, name: "v", role: "binding", checkerSlot: available(1),
    capturedFrom: null, mutable: true });
  body.root.body.statements.nodes[0].expression.tsonic.resolution = { kind: "local", local };
  fixture.checkedFunction.body.statements.nodes[0].expression.tsonic.resolution = { kind: "local", local };
  fixture.types.terms.push({ kind: "tuple", elements: Array.from({ length: includeHole ? 2 : 1 }, () =>
    ({ kind: "required", type: 1, declaration: null })), readonly: false });
  fixture.types.signatures[1].parameters[0].type = 5;
  const sourceNodes = includeHole ? [sourcePattern, sourceHole, sourceBinding, sourceName]
    : [sourcePattern, sourceBinding, sourceName];
  for (const node of sourceNodes) {
    fixture.functionNodes.set(node.id, node);
    fixture.itemNodes.get(fixture.valueDefinition).set(node.id, node);
  }
  const input = fixture.inputFor(body);
  input.localExists = reference => reference.body === fixture.functionBody && fixture.originalFunction.locals[reference.local] !== undefined;
  return { ...fixture, body, input, binding, hole: includeHole ? hole : null };
}

function nestedDeclarationScenario(bodyless) {
  const body = emptyModuleBody();
  const definition = "D[M[P[p];m];declared]";
  const parameterDefinition = "D[M[P[p];m];declared/input]";
  const nestedBody = "B[D[M[P[p];m];declared];function;0]";
  const local = index => ({ body: nestedBody, local: index });
  const endpoint = { declaration: definition, role: bodyless ? "advertised" : "api-body", signature: 1,
    body: bodyless ? null : nestedBody };
  const valueName = { ...header(6, 5), kind: "Identifier", text: "value",
    tsonic: { role: "declaration-name", declaration: { kind: "local", local: local(1) }, storage: 1 } };
  const element = { ...header(5, 4), kind: "BindingElement", dotDotDotToken: null, propertyName: null,
    name: valueName, initializer: { kind: "none" }, tsonic: { role: "binding", declaration: { kind: "local", local: local(1) }, storage: 1, initializer: null } };
  const pattern = { ...header(4, 3), kind: "ArrayBindingPattern", elements: nodeList([element]), tsonic: { storage: 2 } };
  const parameter = { ...header(3, 1), kind: "Parameter", modifiers: null, dotDotDotToken: null, name: pattern,
    questionToken: null, type: null, initializer: { kind: "none" }, tsonic: { declaration: parameterDefinition, local: local(0),
      storage: 2, passing: "by-value", initializer: null, role: "required" } };
  const returned = { ...header(10, 9), kind: "Identifier", text: "value",
    tsonic: { ...typedValue(1), role: "value", resolution: { kind: "local", local: local(1) } } };
  const block = { ...header(8, 1), kind: "Block", statements: nodeList([
    { ...header(9, 8), kind: "ReturnStatement", expression: returned, tsonic: null }]), multiLine: false, tsonic: null };
  const named = { ...header(2, 1), kind: "Identifier", text: "declared",
    tsonic: { role: "declaration-name", declaration: { kind: "definition", definition }, storage: null } };
  const type = { ...header(bodyless ? 3 : 7, 1), kind: "NumberKeyword", tsonic: { type: 1, declarations: [] } };
  const declaration = { ...header(1, 0), kind: "FunctionDeclaration", modifiers: null, typeParameters: null,
    parameters: nodeList(bodyless ? [] : [parameter]), type, fullSignature: null, asteriskToken: null,
    body: bodyless ? null : block, name: named,
    tsonic: { definition, parameters: [], signatures: [endpoint], attributes: [],
      template: bodyless ? null : { body: nestedBody, lexicalBindings: emptyBindings(), dependence: "parametric" } } };
  const end = { ...header(bodyless ? 4 : 11, 0), kind: "EndOfFile", tsonic: null };
  body.root.statements = nodeList([bodyless ? readyStatement(declaration) : { kind: "ready-callable", node: declaration }]);
  body.root.endOfFileToken = end;
  body.nestedBodies = bodyless ? [] : [nestedBody];
  const input = emptyVerificationInput(body);
  const sourceDeclaration = structuredClone(declaration);
  sourceDeclaration.name.tsonic = { core: emptyCore(), role: "declaration-name", declaration: { kind: "definition", definition } };
  sourceDeclaration.type.tsonic = { core: emptyCore(), type: available(1), referencedDefinitions: [] };
  sourceDeclaration.tsonic = { core: emptyCore(), parent: ownerId, definition, parameters: [], signatures: [endpoint],
    attributes: [], memory: available(null), body: bodyless ? null : nestedBody };
  const originalNodes = new Map();
  const collect = node => {
    originalNodes.set(node.id, node);
    for (const child of hirChildren(node)) collect(child);
  };
  if (!bodyless) {
    const sourceParameter = sourceDeclaration.parameters.nodes[0];
    sourceParameter.initializer = null;
    sourceParameter.tsonic = { core: emptyCore(), parent: definition, attributes: [], memory: available(null),
      declaration: { kind: "local", local: local(0) }, declaredType: available(2), inferredTypeBound: null, initializer: null };
    sourceParameter.name.tsonic = { core: emptyCore(), declaration: null, declaredType: available(2) };
    const sourceElement = sourceParameter.name.elements.nodes[0];
    sourceElement.initializer = null;
    sourceElement.tsonic = { core: emptyCore(), declaration: { kind: "local", local: local(1) }, declaredType: available(1) };
    sourceElement.name.tsonic = { core: emptyCore(), role: "declaration-name", declaration: { kind: "local", local: local(1) } };
    sourceDeclaration.body.statements.nodes[0].expression.tsonic = { core: emptyCore(), ...checkedValue(1),
      role: "value", resolution: { kind: "local", local: local(1) } };
    const params = [parameter];
    const locals = [0, 1].map(index => ({ id: index, declaration: { kind: "item", value: { owner: parameterDefinition, node: index === 0 ? 3 : 6 } },
      name: index === 0 ? "input" : "value", role: index === 0 ? "parameter" : "binding", storage: index === 0 ? 2 : 1, capturedFrom: null, mutable: true }));
    const typed = { body: nestedBody, owner: definition, bindings: { kind: "parametric" }, lexicalBindings: emptyBindings(),
      dependence: "parametric", signature: 1, completion: 1, yielded: null, sent: null, params, locals, root: block,
      nestedBodies: [], captures: [], scopes: [], evidence: [], reachesEnd: null, asynchronous: false, generator: false };
    input.module.bodies.push(typed);
    input.source.bodies.push({ ...typed, root: sourceDeclaration.body,
      params: [{ local: 0, declaration: parameterDefinition, role: "required", passing: "by-value", initializer: null }],
      locals: locals.map(({ storage, ...row }) => ({ ...row, checkerSlot: available(storage) })), candidateLists: [] });
  }
  input.source.tree.statements = nodeList([sourceDeclaration]);
  input.source.tree.endOfFileToken = { ...end };
  input.source.bodies[0].nestedBodies = body.nestedBodies;
  input.source.items.push({ definition, node: 1 });
  if (!bodyless) input.source.items.push({ definition: parameterDefinition, node: 3 });
  collect(input.source.tree);
  input.types.terms.push({ kind: "primitive", primitive: "float64" },
    { kind: "tuple", elements: [{ kind: "required", type: 1, declaration: null }], readonly: false });
  input.types.signatures.push({ id: 1, declaration: definition, owner: null, composition: null, kind: "call", typeParameters: [],
    receiver: null, parameters: bodyless ? [] : [{ declaration: parameterDefinition, kind: "required", type: 2, passing: "by-value", initializer: null , acceptsOmission: false }], result: 1 });
  const baseDeclaration = input.declarationOf;
  input.declarationOf = requested => requested === definition || requested === parameterDefinition
    ? { scope: emptyScope(), parameterCount: requested === definition ? bodyless ? 0 : 1 : null, endpoints: requested === definition ? [endpoint] : [] }
    : baseDeclaration(requested);
  input.localExists = reference => reference.body === nestedBody && !bodyless && (reference.local === 0 || reference.local === 1);
  input.nodeOf = reference => {
    const node = originalNodes.get(reference.value.node);
    if (reference.kind === "body") return reference.value.body === bodyId && (reference.value.node < 8 || bodyless || reference.value.node === 11)
      || reference.value.body === nestedBody && reference.value.node >= 8 && reference.value.node <= 10 ? node ?? null : null;
    return reference.value.owner === ownerId || reference.value.owner === definition && reference.value.node >= 1 && reference.value.node <= (bodyless ? 3 : 7)
      || reference.value.owner === parameterDefinition && reference.value.node >= 3 && reference.value.node <= 6 ? node ?? null : null;
  };
  replaceScopeInventory(input, Array.from({ length: bodyless ? 2 : 3 }, emptyScope));
  return { body, input, parameter, pattern };
}

let hirChildren;
before(async () => { ({ childrenOfSyntax: hirChildren } = await import("../../packages/host/dist/ir-hir/index.js")); });

test("a genuine bodyless callable has no invented execution parameter namespace", () => {
  const fixture = nestedDeclarationScenario(true);
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("nested callable parameter patterns retain actual nested local storage, not the enclosing module's", () => {
  const fixture = nestedDeclarationScenario(false);
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  fixture.pattern.elements.nodes[0].name.tsonic.storage = 0;
  assert.equal(verifyBody(fixture.input, fixture.body).some(violation => violation.rule === "binding-storage"), true);
});

test("ready chapter callable and body share the actual pattern formal and reject crossed ownership", async () => {
  const { createAccount, accountFailure } = await import("../../packages/host/dist/dataflow/index.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/verification-work.js");
  const fixture = nestedDeclarationScenario(false);
  const module = fixture.input.module;
  const nested = module.bodies[1];
  const [{ node: callable }] = fixture.body.root.statements.nodes;
  const formal = fixture.parameter;
  const bodyScopesOf = fixture.input.bindingScopesOf;
  fixture.input.bindingScopesOf = (target, subject, visit) => target.kind === "module" && target.module === module.module && module === subject
    ? completeScopes([]) : bodyScopesOf(target, subject, visit);
  const result = verifyChapter(fixture.input, module);
  assert.deepEqual(result.map(row => row.rule), []);
  assert.deepEqual(verifyBody(fixture.input, fixture.body).map(row => row.rule), []);
  assert.equal(callable.parameters.nodes[0] === nested.params[0], true);
  assert.equal(callable.body === nested.root, true);
  fixture.pattern.elements.nodes[0].name.tsonic.storage = 0;
  assert.equal(verifyBody(fixture.input, fixture.body).some(row => row.rule === "binding-storage" && row.site.node === 6), true);
  fixture.pattern.elements.nodes[0].name.tsonic.storage = 1;

  const crossed = { ...callable, parameters: { ...callable.parameters, nodes: [{ ...formal }] } };
  const crossedModule = { ...module, tree: { kind: "ready-root", root: {
    ...fixture.body.root, statements: nodeList([{ kind: "ready-callable", node: crossed }]),
  } } };
  const refused = verifyChapter(fixture.input, crossedModule);
  assert.equal(refused.some(row => row.rule === "nested-template-identity" && row.site.node === callable.id), true);

  const successfulReads = checkTirVerifierAdmissionCuts(admitFixtureRead, product.verifyTirModule, fixture.input, module);
  assert.equal(successfulReads.filter(read => read === "bodyOf").length, 2);
  for (const [maximumWork, maximumResultEntries] of [[0, 1000000], [1000000, 0]]) {
    const account = createAccount({ maximumWork, maximumResultEntries });
    const candidate = { ...module, bodies: [...module.bodies] };
    Object.defineProperty(candidate.bodies, "0", { get() { assert.fail("an unpaid candidate body row was read"); } });
    const result = product.verifyTirModule(fixture.input, candidate, tirReadyReadAdmission(account));
    assert.equal(result.kind === "resource-stop" && result.stop === accountFailure(account), true);
    assert.deepEqual(Object.keys(result), ["kind", "stop"]);
  }
});

test("one Typed formal initializer slot admits its tag and only the reached phase root", async () => {
  const { chapterSyntaxSlots, admitDefaultInitializer } = await import("../../packages/host/dist/ir-tir/chapter-syntax.js");
  const { createInstantiationMeter, admitCheckedProjection, chargeInstantiationWork } = await import("../../packages/host/dist/ir-program/work.js");
  const { accountFailure } = await import("../../packages/host/dist/dataflow/index.js");
  const fixture = nestedDeclarationScenario(false);
  const formal = fixture.parameter;
  const typed = fixture.input.module.bodies[1].root.statements.nodes[0].expression;
  const checked = fixture.input.source.bodies[1].root.statements.nodes[0].expression;
  const limits = (maximumWork, maximumCreatedRecords) => ({ maximumWork, maximumCreatedRecords, maximumBindingVectorsPerArtifact: 1,
    typeExpansion: { maximumDepth: 10, maximumVisits: 1000, maximumUnionMembers: 100, maximumIntersectionMembers: 100 } });
  const reads = [];
  const invoke = (kind, root, maximumWork, maximumRecords, borrow = null) => {
    reads.length = 0;
    Object.defineProperty(formal, "initializer", { configurable: true, get() {
      reads.push("tag");
      if (kind === "none") return { kind, get root() { assert.fail("none has no child"); } };
      return { kind, get root() { reads.push("root"); return root; } };
    } });
    const slot = [...chapterSyntaxSlots({ kind: "formal", node: formal })].find(row => row.kind === "default-initializer");
    assert.deepEqual(reads, []);
    const meter = createInstantiationMeter(limits(maximumWork, maximumRecords));
    const selected = admitDefaultInitializer(slot, () => admitCheckedProjection(meter, 1, 1), () => chargeInstantiationWork(meter),
      borrow === null ? null : () => { reads.push("checked"); return borrow(meter); });
    return { selected, stop: meter.failure ?? accountFailure(meter.account) };
  };
  for (const [kind, root] of [["ready-default", typed], ["checked-default", checked]]) {
    for (const [work, records, prefix] of [[0, 0, []], [1, 0, []], [1, 1, ["tag"]]]) {
      const { selected, stop } = invoke(kind, root, work, records);
      assert.equal(selected.kind === "refused" && selected.stop === stop, true);
      assert.deepEqual(Object.keys(selected), ["kind", "stop"]);
      assert.deepEqual(reads, prefix);
    }
    const { selected } = invoke(kind, root, 2, 1);
    assert.equal(selected.kind, "complete");
    assert.equal(selected.value.kind, kind);
    assert.equal(selected.value.root === root, true);
    assert.deepEqual(reads, ["tag", "root"]);
  }
  const { selected } = invoke("none", null, 1, 1);
  assert.equal(selected.kind, "complete");
  assert.deepEqual(selected.value, { kind: "none" });
  assert.deepEqual(reads, ["tag"]);
  const borrow = () => ({ kind: "complete", value: checked });
  const afterEdge = invoke("ready-default", typed, 2, 1, borrow);
  assert.equal(afterEdge.selected.kind === "complete" && afterEdge.selected.value.kind === "checked-default"
    && afterEdge.selected.value.root === checked, true);
  assert.deepEqual(reads, ["tag", "checked"]);
  const beforeEdge = invoke("ready-default", typed, 1, 1, borrow);
  assert.equal(beforeEdge.selected.kind === "refused" && beforeEdge.selected.stop === beforeEdge.stop, true);
  assert.deepEqual(reads, ["tag"]);
  const afterRead = invoke("ready-default", typed, 2, 1, meter => ({ kind: "refused", stop: chargeInstantiationWork(meter) }));
  assert.equal(afterRead.selected.kind === "refused" && afterRead.selected.stop === afterRead.stop, true);
  assert.deepEqual(reads, ["tag", "checked"]);
});

test("the published Typed chapter leaves actual unopened declarations and supplied defaults checked", async () => {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const root = "/project/node_modules/dependency";
  const module = fixture.moduleOf(fixture.packageOf(root), "index.ts");
  const source = 'import { choose } from "dependency"; '
    + "export function supplied(value:boolean):boolean { return choose(value, value); }";
  const input = analysisInput(fixture, "sdk-minimal", source, ["supplied"]);
  input.snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    externalEntries: input.snapshot.contributions.externalEntries,
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
    extraFiles: { [root + "/package.json"]: JSON.stringify({ name: "dependency", version: "1.0.0", types: "index.ts" }) },
    otherPackages: [{ root, name: "dependency", modules: { "index.ts": ["source",
      "export function choose<T>(value:T, fallback:T=value):T { return fallback; } "
      + "export function latent(value:boolean):boolean { return value; }", false] } }] });
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === module);
  const initializer = chapter.bodies.find(row => row.tir.root.kind === "SourceFile");
  const selection = chapter.bodies.find(row => row.kind === "selected" && row.tir.params.length === 2);
  const unopened = initializer.tir.root.statements.nodes.find(slot => slot.node.name?.text === "latent");
  assert.equal(unopened.kind, "checked-declaration");
  assert.equal(selection.tir.params[1].initializer.kind, "checked-default");
  assert.equal(chapter.bodies.some(row => row.kind === "selected" && row.tir.body === unopened.node.tsonic.body), false);
  assert.equal(selection.tir.params[1].initializer.root.kind, "Identifier");
  assert.equal(selection.tir.params[1].initializer.root.text, "value");
});

function siblingIdentityScenario(sourceShared, typedShared) {
  const body = emptyModuleBody();
  const first = { ...header(1, 0), kind: "EmptyStatement", tsonic: null };
  const second = sourceShared ? first : { ...header(2, 0), kind: "EmptyStatement", tsonic: null };
  const firstTyped = { ...first };
  const secondTyped = typedShared ? firstTyped : { ...second };
  const end = { ...header(sourceShared ? 2 : 3, 0), kind: "EndOfFile", tsonic: null };
  body.root.statements = nodeList([readyStatement(firstTyped), readyStatement(secondTyped)]);
  body.root.endOfFileToken = { ...end };
  const input = emptyVerificationInput(body, [first, second, end]);
  input.source.tree.statements = nodeList([first, second]);
  input.source.tree.endOfFileToken = end;
  return { body, input, firstTyped, second };
}

function layeredSyntaxScenario(depth) {
  const body = emptyModuleBody();
  const source = [];
  const typed = [];
  for (let level = depth; level >= 1; level--) {
    const child = source[0];
    const typedChild = typed[0];
    source.unshift({ ...header(level, level - 1), kind: "Block", statements: nodeList(child === undefined ? [] : [child, child]),
      multiLine: false, tsonic: null });
    typed.unshift({ ...header(level, level - 1), kind: "Block", statements: nodeList(typedChild === undefined ? [] : [typedChild, typedChild]),
      multiLine: false, tsonic: null });
  }
  const end = { ...header(depth + 1, 0), kind: "EndOfFile", tsonic: null };
  body.root.statements = nodeList([readyStatement(typed[0])]);
  body.root.endOfFileToken = { ...end };
  const input = emptyVerificationInput(body, [...source, end]);
  input.source.tree.statements = nodeList([source[0]]);
  input.source.tree.endOfFileToken = end;
  return { body, input, source, typed };
}

function twoParameterScenario() {
  const fixture = genericFunctionScenario({ callable: 2, typeParameter: 3, typeName: 4, parameter: 5,
    parameterName: 6, block: 9, return: 10, value: 11, end: 12 });
  const definition = "D[M[P[p];m];f/w]";
  const local = { body: fixture.functionBody, local: 1 };
  const declaration = { kind: "local", local };
  const source = { kind: "item", value: { owner: definition, node: 7 } };
  const first = fixture.checkedFunction.parameters.nodes[0];
  const name = { ...first.name, id: 8, parent: 7, text: "w", tsonic: { ...first.name.tsonic, declaration } };
  const parameter = { ...first, id: 7, name, tsonic: { ...first.tsonic, declaration } };
  fixture.checkedFunction.parameters.nodes.push(parameter);
  fixture.originalFunction.params.push({ local: 1, declaration: definition, role: "required", passing: "by-value", initializer: null });
  fixture.originalFunction.locals.push({ id: 1, declaration: source, name: "w", role: "parameter", checkerSlot: available(1),
    capturedFrom: null, mutable: true });
  for (const body of [fixture.functionTemplate, ...fixture.instances]) {
    const first = body.root.parameters.nodes[0];
    const storage = first.tsonic.storage;
    const name = { ...first.name, id: 8, parent: 7, text: "w", tsonic: { ...first.name.tsonic, declaration } };
    body.root.parameters.nodes.push({ ...first, id: 7, name, tsonic: { ...first.tsonic, declaration: definition, local } });
    body.locals.push({ id: 1, declaration: source, name: "w", role: "parameter", storage, capturedFrom: null, mutable: true });
  }
  for (const signature of fixture.types.signatures.slice(1)) signature.parameters.push({ declaration: definition,
    kind: "required", type: signature.result, passing: "by-value", initializer: null, acceptsOmission: false });
  fixture.declarations.get(fixture.definition).parameterCount = 2;
  fixture.declarations.set(definition, { scope: fixture.scope, parameterCount: 0, endpoints: [] });
  for (const node of [parameter, name]) { fixture.functionNodes.set(node.id, node); fixture.outerNodes.set(node.id, node); }
  fixture.itemNodes.set(definition, new Map([[7, parameter], [8, name]]));
  fixture.inputFor(fixture.outer).source.items.push({ definition, node: 7 });
  const inputFor = body => {
    const input = fixture.inputFor(body);
    input.localExists = reference => reference.body === fixture.functionBody && fixture.originalFunction.locals[reference.local] !== undefined;
    return input;
  };
  return { ...fixture, inputFor };
}

function callScenario(mode = "sync") {
  const asynchronous = mode === "async" || mode === "async-generator";
  const generator = mode === "generator" || mode === "async-generator";
  const typeParameter = 4 + (asynchronous ? 1 : 0);
  const parameter = typeParameter + 2;
  const block = parameter + 2 + (generator ? 1 : 0);
  const returning = block + 1 + (generator ? 3 : 0);
  const argument = returning + 2;
  const name = argument + 1;
  const reference = argument + 2;
  const fixture = genericFunctionScenario({ callable: 3, typeParameter, typeName: typeParameter + 1, parameter,
    parameterName: parameter + 1, block, return: returning, value: returning + 1, end: argument + 3 });
  const hasWrapper = asynchronous || generator;
  const target = fixture.instances[0];
  const input = fixture.inputFor(fixture.outer);
  const published = [fixture.functionTemplate, ...fixture.instances];
  const wrapperDefinition = generator ? "D[M[P[core];iteration];Generator]" : "D[M[P[core];async];Promise]";
  if (hasWrapper) {
    const wrapper = type => ({ kind: "declared", definition: wrapperDefinition,
      arguments: generator ? [3, type, 0] : [type], facet: "instance", extent: null });
    fixture.types.terms.push(wrapper(2), wrapper(1), wrapper(3));
    fixture.types.signatures[1].result = 6;
    fixture.types.signatures[2].result = 5;
    fixture.types.signatures[3].result = 7;
    input.nominalOf = definition => definition === wrapperDefinition ? { kind: "declared", facets: ["instance"] } : null;
  }
  const originalSignature = fixture.types.signatures[1];
  const argumentChannel = (index, type) => available({ type, component: { root: originalSignature.owner,
    path: [{ kind: "result", signature: originalSignature.id }, { kind: "argument-place", index }] } });
  fixture.originalFunction.suspension = generator ? { kind: asynchronous ? "async-generator" : "generator",
    yielded: argumentChannel(0, 3), completion: argumentChannel(1, 1), sent: argumentChannel(2, 0) }
    : asynchronous ? { kind: "async", completion: argumentChannel(0, 1) } : null;
  for (const body of published) {
    body.asynchronous = asynchronous;
    body.generator = generator;
    body.yielded = generator ? 3 : null;
    body.sent = generator ? 0 : null;
    body.root.parent = 0;
    body.root.kind = "FunctionDeclaration";
    body.root.name = { ...header(name, 3), kind: "Identifier", text: "f",
      tsonic: { role: "declaration-name", declaration: { kind: "definition", definition: fixture.definition }, storage: null } };
    body.root.tsonic = body.root.tsonic.callable;
    body.root.modifiers = asynchronous ? nodeList([{ ...header(4, 3), kind: "AsyncKeyword", tsonic: null }]) : null;
    body.root.asteriskToken = generator ? { ...header(block - 1, 3), kind: "AsteriskToken", tsonic: null } : null;
    if (generator) {
      const value = { ...header(block + 3, block + 2), kind: "NumericLiteral", text: "1", tokenFlags: [],
        tsonic: { ...typedValue(3), role: "value", value: { numerator: 1n, denominator: 1n, negativeZero: false } } };
      const yielded = { ...header(block + 2, block + 1), kind: "YieldExpression", asteriskToken: null, expression: value,
        tsonic: { ...typedValue(0), protocol: { kind: "decided", decision: { kind: "yield", asynchronous, steps: [],
          value: 3, completion: body.completion, sent: 0, thrown: 0 } } } };
      body.root.body.statements.nodes.unshift({ ...header(block + 1, block), kind: "ExpressionStatement", expression: yielded, tsonic: null });
    }
  }
  fixture.checkedFunction.parent = 0;
  fixture.checkedFunction.kind = "FunctionDeclaration";
  fixture.checkedFunction.name = { ...header(name, 3), kind: "Identifier", text: "f",
    tsonic: { core: emptyCore(), role: "declaration-name", declaration: { kind: "definition", definition: fixture.definition } } };
  const { core, parent, attributes, definition, parameters, signatures, body } = fixture.checkedFunction.tsonic;
  fixture.checkedFunction.tsonic = { core, parent, attributes, definition, parameters, signatures, memory: available(null), body };
  fixture.functionNodes.set(name, fixture.checkedFunction.name);
  fixture.itemNodes.get(fixture.definition).set(name, fixture.checkedFunction.name);
  fixture.checkedFunction.modifiers = asynchronous ? nodeList([{ ...header(4, 3), kind: "AsyncKeyword", tsonic: null }]) : null;
  fixture.checkedFunction.asteriskToken = generator ? { ...header(block - 1, 3), kind: "AsteriskToken", tsonic: null } : null;
  if (asynchronous) fixture.functionNodes.set(4, fixture.checkedFunction.modifiers.nodes[0]);
  if (generator) {
    fixture.functionNodes.set(block - 1, fixture.checkedFunction.asteriskToken);
    const value = { ...header(block + 3, block + 2), kind: "NumericLiteral", text: "1", tokenFlags: [],
      tsonic: { core: emptyCore(), role: "value", value: checkedValue(3),
        literal: { kind: "number", token: "1", value: { numerator: 1n, denominator: 1n, negativeZero: false } } } };
    const yielded = { ...header(block + 2, block + 1), kind: "YieldExpression", asteriskToken: null, expression: value,
      tsonic: { core: emptyCore(), ...checkedValue(0), protocol: available({ kind: "yield", subject: block + 3,
        yielded: 3, sent: 0, completion: 1 }) } };
    const statement = { ...header(block + 1, block), kind: "ExpressionStatement", expression: yielded, tsonic: null };
    fixture.checkedFunction.body.statements.nodes.unshift(statement);
    for (const node of [statement, yielded, value]) fixture.functionNodes.set(node.id, node);
  }
  for (const [identity, node] of fixture.functionNodes) {
    fixture.outerNodes.set(identity, node);
    if (identity === 4 && asynchronous || generator && identity >= block + 1 && identity <= block + 3 || identity === block - 1 && generator) {
      fixture.itemNodes.get(fixture.definition).set(identity, node);
    }
  }
  const result = hasWrapper ? 5 : 2;
  const advertised = { declaration: fixture.definition, role: "advertised", signature: 1, body: fixture.functionBody };
  const api = { declaration: fixture.definition, role: "api-body", signature: 2, body: fixture.functionBody };
  fixture.declarations.get(fixture.definition).endpoints.push(advertised, api);
  const bindings = { ...emptyBindings(), methodBindings: [{ kind: "bound", parameter: fixture.typeDefinition, type: 2 }] };
  const decision = { candidate: 0, advertised, api, bindings, implementationBindings: bindings,
    parameters: [{ kind: "argument", parameter: 0, argument: 0, component: null, passing: "by-value" }],
    completion: { signature: 2, completion: 2, yielded: generator ? 3 : null, sent: generator ? 0 : null }, result,
    activation: hasWrapper ? input.selectedNativeFacts.handleActivation : null };
  const callee = { decision, activation: { body: fixture.functionBody, bindings: target.bindings } };
  const value = { ...header(argument, 2), kind: "StringLiteral", text: "s", tokenFlags: [],
    tsonic: { ...typedValue(2), role: "value", value: "s" } };
  const resolution = { kind: "definition", definition: fixture.definition, aliases: [] };
  const callable = { ...header(reference, 2), kind: "Identifier", text: "f",
    tsonic: { ...typedValue(4), role: "value", resolution } };
  const call = { ...header(2, 1), kind: "CallExpression", expression: callable,
    questionDotToken: null, typeArguments: null, arguments: nodeList([value]),
    tsonic: { ...typedValue(result), application: { kind: "decided", decision: { callee, receiver: null,
      arguments: [{ kind: "provided", parameter: 0, expression: argument }] } }, operation: null } };
  fixture.outer.root.statements.nodes[0].node.expression = call;
  fixture.outer.root.statements.nodes.push({ kind: "ready-callable", node: fixture.functionTemplate.root });
  const captured = { kind: "call", receiver: null, arguments: [{ kind: "value", expression: argument }], typeArguments: [],
    candidates: available(0), resolvedSignature: available(2),
    authoredOffers: { declarations: [{ declaration: fixture.definition, signature: 1 }], selected: 0 } };
  const checkedArgument = { ...header(argument, 2), kind: "StringLiteral", text: "s", tokenFlags: [],
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(2), literal: { kind: "string", value: "s" } } };
  const checkedCallable = { ...header(reference, 2), kind: "Identifier", text: "f",
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(4), resolution } };
  const checkedCall = { ...header(2, 1), kind: "CallExpression", expression: checkedCallable,
    questionDotToken: null, typeArguments: null, arguments: nodeList([checkedArgument]),
    tsonic: { core: emptyCore(), ...checkedValue(result), application: available(captured) } };
  input.source.tree.statements.nodes[0].expression = checkedCall;
  input.source.tree.statements.nodes.push(fixture.checkedFunction);
  input.source.bodies[0].candidateLists = [{ id: 0, candidates: [{ ordinal: 0, declaration: fixture.definition,
    appliedSignature: available(2), bindings: available(bindings), conditionalFailure: available(null), contributions: [] }] }];
  for (const node of [checkedCall, checkedCallable, checkedArgument]) {
    fixture.outerNodes.set(node.id, node);
    fixture.outerBodyNodes.set(node.id, node);
  }
  replaceScopeInventory(input, [emptyScope(), fixture.scope, fixture.scope, fixture.scope, emptyScope()]);
  return { ...fixture, input, body: fixture.outer, call, callee, target, decision, captured, checkedCall, checkedArgument };
}

function deferredConversionScenario() {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  const value = body.root.body.statements.nodes[0].expression;
  const component = { kind: "body", value: { body: body.body, node: value.id } };
  const evidence = { type: 1, component, category: { kind: "parameter", declaration: fixture.typeDefinition },
    numeric: null, sum: null, nominal: null, pointer: null };
  const context = { occurrence: { body: body.body, node: value.id }, origin: origin(), bindings: body.lexicalBindings };
  const deferred = { invocation: { rule: "embed", input: { context, from: evidence, to: evidence, role: "return" } }, result: 1 };
  value.tsonic.conversion = { kind: "deferred", deferred };
  const input = fixture.inputFor(body);
  replaceScopeInventory(input, [fixture.scope, fixture.scope, fixture.scope]);
  return { ...fixture, body, input, value, deferred, context };
}

function genericObjectScenario() {
  const fixture = genericFunctionScenario({ callable: 2, typeParameter: 3, typeName: 4, parameter: 5,
    parameterName: 6, block: 7, return: 8, value: 12, end: 13 });
  const key = { kind: "text", value: "x" };
  const provenance = { kind: "mapped", owner: { kind: "body", value: { body: fixture.functionBody, node: 10 } }, key };
  const member = type => ({ key, origins: [provenance], readOrigins: [provenance], writeOrigins: [provenance],
    kind: "property", read: type, write: type, optional: false, readonly: false });
  const members = [member(1), member(2), member(3)];
  fixture.types.terms.push(...members.map(actual => ({ kind: "shape", members: [actual], indexes: [], calls: [], constructs: [] })));
  const facts = [];
  const queries = [];
  const bodies = [fixture.functionTemplate, ...fixture.instances];
  for (const [position, body] of bodies.entries()) {
    const type = position + 1;
    const storage = position + 5;
    const value = body.root.body.statements.nodes[0].expression;
    value.parent = 10;
    const name = { ...header(11, 10), kind: "Identifier", text: "x", tsonic: { role: "property-name", key } };
    const decision = { key, origins: [provenance], selectedDeclarations: [], primary: null, read: type, write: type,
      getter: null, setter: null, bindings: body.lexicalBindings, location: { kind: "data", check: { kind: "none" }, receiver: "in-place" } };
    const property = { ...header(10, 9), kind: "PropertyAssignment", modifiers: null, name, postfixToken: null,
      type: null, initializer: value, tsonic: { key, member: { kind: "decided", decision: { decision, getter: null, setter: null } } } };
    const expression = { ...header(9, 8), kind: "ObjectLiteralExpression", properties: nodeList([property]), multiLine: false,
      tsonic: { ...typedValue(storage), role: "value", construction: selectedOperation({ kind: "object-construction", parts: [] }, storage) } };
    body.root.body.statements.nodes[0].expression = expression;
    body.completion = storage;
    fixture.types.signatures[position + 1].result = storage;
    facts.push({ instance: { body: fixture.functionBody, bindings: body.bindings },
      occurrence: { kind: "selection", node: 10, ordinal: 0 }, table: { receiver: storage, members: [members[position]],
        indexes: [], calls: [], constructs: [], accessors: [], constructors: [], completeness: { kind: "complete" } } });
  }
  const checkedValueNode = fixture.checkedFunction.body.statements.nodes[0].expression;
  checkedValueNode.parent = 10;
  const checkedName = { ...header(11, 10), kind: "Identifier", text: "x",
    tsonic: { core: emptyCore(), role: "property-name", key: available(key), origins: available([provenance]) } };
  const checkedProperty = { ...header(10, 9), kind: "PropertyAssignment", modifiers: null, name: checkedName,
    postfixToken: null, type: null, initializer: checkedValueNode,
    tsonic: { core: emptyCore(), key: available(key), origins: available([provenance]) } };
  const checkedExpression = { ...header(9, 8), kind: "ObjectLiteralExpression", properties: nodeList([checkedProperty]), multiLine: false,
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(5) } };
  fixture.checkedFunction.body.statements.nodes[0].expression = checkedExpression;
  for (const node of [checkedExpression, checkedProperty, checkedName]) {
    fixture.functionNodes.set(node.id, node);
    fixture.outerNodes.set(node.id, node);
    fixture.itemNodes.get(fixture.definition).set(node.id, node);
  }
  const scopes = new Map([[fixture.outer, [emptyScope(), emptyScope()]],
    [fixture.functionTemplate, [fixture.scope, fixture.scope, fixture.scope]],
    ...fixture.instances.map(body => [body, [fixture.scope, fixture.scope, fixture.scope, fixture.scope]])]);
  const inputFor = body => {
    const input = fixture.inputFor(body);
    replaceScopeInventory(input, scopes.get(body));
    input.memberTableOf = (instance, occurrence) => {
      queries.push({ instance, occurrence });
      const fact = facts.find(fact => isDeepStrictEqual(fact.instance, instance) && isDeepStrictEqual(fact.occurrence, occurrence));
      return fact === undefined ? null : { inventory: fact.table };
    };
    return input;
  };
  return { ...fixture, inputFor, facts, queries };
}

function contextualLiteralScenario() {
  const fixture = memberScenario("property");
  const original = fixture.input.source.tree.statements.nodes[0].expression;
  const typed = fixture.body.root.statements.nodes[0].node.expression;
  const key = { kind: "text", value: "y" };
  const provenance = { kind: "mapped", owner: { kind: "body", value: { body: bodyId, node: 2 } }, key };
  const decision = { ...fixture.decision, key, origins: [provenance], bindings: emptyBindings() };
  const name = { ...header(7, 6), kind: "Identifier", text: "y", tsonic: { role: "property-name", key } };
  const value = { ...header(8, 6), kind: "StringLiteral", text: "second", tokenFlags: [],
    tsonic: { ...typedValue(), role: "value", value: "second" } };
  const property = { ...header(6, 2), kind: "PropertyAssignment", modifiers: null, name, postfixToken: null, type: null,
    initializer: value, tsonic: { key, member: { kind: "decided", decision: { decision, getter: null, setter: null } } } };
  const checkedName = { ...header(7, 6), kind: "Identifier", text: "y",
    tsonic: { core: emptyCore(), role: "property-name", key: available(key), origins: available([provenance]) } };
  const checkedValueNode = { ...header(8, 6), kind: "StringLiteral", text: "second", tokenFlags: [],
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(), literal: { kind: "string", value: "second" } } };
  const checkedProperty = { ...header(6, 2), kind: "PropertyAssignment", modifiers: null, name: checkedName,
    postfixToken: null, type: null, initializer: checkedValueNode,
    tsonic: { core: emptyCore(), key: available(key), origins: available([provenance]) } };
  typed.properties.nodes.push(property);
  original.properties.nodes.push(checkedProperty);
  const actualMember = { ...fixture.table.members[0], key, origins: [provenance], readOrigins: [provenance], writeOrigins: [provenance] };
  const table = { ...fixture.table, receiver: 2, members: [actualMember] };
  fixture.input.types.terms.push({ kind: "shape", members: [actualMember], indexes: [], calls: [], constructs: [] });
  fixture.facts.push({ instance: { body: bodyId, bindings: { kind: "parametric" } },
    occurrence: { kind: "selection", node: 6, ordinal: 0 }, table });
  bodyScopes(fixture.input, fixture.body).push(emptyScope());
  const source = fixture.input.source.tree;
  source.endOfFileToken = { ...header(9, 0), kind: "EndOfFile", tsonic: null };
  fixture.body.root.endOfFileToken = { ...header(9, 0), kind: "EndOfFile", tsonic: null };
  const first = original.properties.nodes[0];
  const nodes = new Map([source, source.endOfFileToken, source.statements.nodes[0], original, first, first.name, first.initializer,
    checkedProperty, checkedName, checkedValueNode].map(node => [node.id, node]));
  fixture.input.nodeOf = reference => reference.kind === "body" ? reference.value.body === bodyId ? nodes.get(reference.value.node) ?? null : null
    : reference.value.owner === ownerId ? nodes.get(reference.value.node) ?? null : null;
  return fixture;
}

function argumentScenario(form = "whole", passing = "by-value") {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  const definition = "D[M[P[api];collections];f]";
  const items = "D[M[P[api];collections];items]";
  const nextDefinition = "D[M[P[api];collections];Iterator/next]";
  const initializerOwner = "D[M[P[api];collections];f/default]";
  const initializerBody = `B[${initializerOwner};default-argument;0]`;
  const advertised = { declaration: definition, role: "advertised", signature: 1, body: null };
  const api = { declaration: definition, role: "api-signature", signature: 1, body: null };
  const omitted = form === "empty-rest" || form === "optional" || form === "default";
  const values = form === "values";
  const tuple = form === "unknown" ? null : form === "empty" || omitted ? [] : [2, 2];
  const formal = (name, kind, type, initializer = null) => ({ declaration: `D[M[P[api];collections];f/${name}]`,
    kind, type, passing, initializer, acceptsOmission: kind !== "required" });
  const parameters = form === "whole" ? [formal("head", "required", 2), formal("tail", "rest", 4)]
    : [formal("tail", form === "optional" ? "optional" : form === "default" ? "default" : "rest",
      omitted && form !== "empty-rest" ? 2 : 4, form === "default" ? initializerBody : null)];
  const mappings = form === "whole" ? [
    { kind: "argument", parameter: 0, argument: 0, component: 0, passing },
    { kind: "rest", parameter: 1, arguments: [0], passing },
  ] : form === "optional" ? [{ kind: "omitted", parameter: 0, type: 2 }]
    : form === "default" ? [{ kind: "default", parameter: 0, initializer: initializerBody }]
      : [{ kind: "rest", parameter: 0, arguments: omitted ? [] : values ? [0, 1, 2] : [0], passing }];
  const decision = { candidate: 0, advertised, api, bindings: emptyBindings(), implementationBindings: emptyBindings(),
    parameters: mappings, completion: { signature: 1, completion: 0, yielded: null, sent: null }, result: 0, activation: null };
  const callee = { decision, activation: null };
  const originals = [];
  const pair = (kind, identity, parent, fields, checkedPhase, typedPhase) => {
    const original = { ...header(identity, parent), kind, ...fields, tsonic: checkedPhase };
    const typed = { ...header(identity, parent), kind, ...fields, tsonic: typedPhase };
    originals.push(original);
    return { original, typed };
  };
  const target = pair("Identifier", 3, 2, { text: "f" },
    { core: emptyCore(), role: "value", value: checkedValue(1), resolution: { kind: "definition", definition, aliases: [] } },
    { ...typedValue(1), role: "value", resolution: { kind: "definition", definition, aliases: [] } });
  const expression = values ? 6 : 5;
  const sourceArguments = [];
  const typedArguments = [];
  const capturedArguments = [];
  const parts = [];
  const numeric = identity => pair("NumericLiteral", identity, 2, { text: "1", tokenFlags: [] },
    { core: emptyCore(), role: "value", value: checkedValue(2),
      literal: { kind: "number", token: "1", value: { numerator: 1n, denominator: 1n, negativeZero: false } } },
    { ...typedValue(2), role: "value", value: { numerator: 1n, denominator: 1n, negativeZero: false } });
  if (values) {
    const value = numeric(4);
    sourceArguments.push(value.original);
    typedArguments.push(value.typed);
    capturedArguments.push({ kind: "value", expression: 4 });
    parts.push({ kind: "value", expression: 4 });
  }
  if (!omitted) {
    const core = emptyCore();
    core.argumentPassing = available({ role: "argument", mode: passing,
      storageExpression: { kind: "body", value: { body: bodyId, node: expression } } });
    const operand = pair("Identifier", expression, expression - 1, { text: "items" },
      { core, role: "value", value: checkedValue(5), resolution: { kind: "declarations", definitions: [items] } },
      { ...typedValue(5), role: "value", resolution: { kind: "definition", definition: items, aliases: [] } });
    const protocol = { kind: "decided", decision: { kind: "spread", asynchronous: false, steps: [],
      value: 2, completion: 0, sent: 0, thrown: 0 } };
    const spread = { ...header(expression - 1, 2), kind: "SpreadElement", expression: operand.typed,
      tsonic: { ...typedValue(5), protocol } };
    const checkedSpread = { ...header(expression - 1, 2), kind: "SpreadElement", expression: operand.original,
      tsonic: { core: emptyCore(), ...checkedValue(5), protocol: available({ kind: "spread", asynchronous: false,
        subject: expression, iterator: 5, element: 2, completion: 0, sent: 0, next: 2, finish: null, fail: null }) } };
    originals.push(checkedSpread);
    sourceArguments.push(checkedSpread);
    typedArguments.push(spread);
    capturedArguments.push({ kind: "spread", expression, tuple: available(tuple) });
    parts.push({ kind: "spread", expression, tuple });
  }
  if (values) {
    const value = numeric(7);
    sourceArguments.push(value.original);
    typedArguments.push(value.typed);
    capturedArguments.push({ kind: "value", expression: 7 });
    parts.push({ kind: "value", expression: 7 });
  }
  const instance = { body: initializerBody, bindings: { kind: "parametric" } };
  const argumentsByParameter = form === "whole" ? [{ kind: "provided", parameter: 0, expression }, { kind: "rest", parameter: 1, parts }]
    : omitted ? [{ kind: "omitted", parameter: 0, value: form === "optional" ? { kind: "absence" }
      : form === "default" ? { kind: "initializer", instance } : { kind: "empty-rest" } }]
      : [{ kind: "rest", parameter: 0, parts }];
  const application = { callee, receiver: null, arguments: argumentsByParameter };
  const captured = { kind: "call", receiver: null, arguments: capturedArguments, typeArguments: [],
    candidates: available(0), resolvedSignature: available(1),
    authoredOffers: { declarations: [{ declaration: definition, signature: 1 }], selected: 0 } };
  const call = { ...header(2, 1), kind: "CallExpression", expression: target.typed, questionDotToken: null,
    typeArguments: null, arguments: nodeList(typedArguments),
    tsonic: { ...typedValue(), application: { kind: "decided", decision: application }, operation: null } };
  const checkedCall = { ...header(2, 1), kind: "CallExpression", expression: target.original, questionDotToken: null,
    typeArguments: null, arguments: nodeList(sourceArguments),
    tsonic: { core: emptyCore(), ...checkedValue(), application: available(captured) } };
  const statement = { ...header(1, 0), kind: "ExpressionStatement", expression: call, tsonic: null };
  const checkedStatement = { ...header(1, 0), kind: "ExpressionStatement", expression: checkedCall, tsonic: null };
  const end = omitted ? 4 : values ? 8 : 6;
  body.root.statements = nodeList([readyStatement(statement)]);
  body.root.endOfFileToken = { ...header(end, 0), kind: "EndOfFile", tsonic: null };
  input.source.tree.statements = nodeList([checkedStatement]);
  input.source.tree.endOfFileToken = { ...header(end, 0), kind: "EndOfFile", tsonic: null };
  input.source.bodies[0].candidateLists = [{ id: 0, candidates: [{ ordinal: 0, declaration: definition,
    appliedSignature: available(1), bindings: available(emptyBindings()), conditionalFailure: available(null), contributions: [] }] }];
  input.types.terms.push({ kind: "callable", calls: [1], constructs: [] }, { kind: "primitive", primitive: "int32" },
    { kind: "string" }, { kind: "array", element: 2, readonly: false }, tuple === null
      ? { kind: "array", element: 2, readonly: false }
      : { kind: "tuple", elements: tuple.map(type => ({ kind: "required", type, declaration: null })), readonly: false });
  input.types.signatures.push({ id: 1, declaration: definition, owner: { kind: "item", value: { owner: definition, node: 0 } },
    composition: null, kind: "call", typeParameters: [], receiver: null, parameters, result: 0 });
  const foreignName = { ...header(0), origin: { module: "M[P[api];collections]", start: 0, length: 0, derived: [] },
    kind: "Identifier", text: "f",
    tsonic: { core: emptyCore(), role: "declaration-name", declaration: { kind: "definition", definition } } };
  const nextName = { ...header(0), origin: foreignName.origin, kind: "Identifier", text: "next",
    tsonic: { core: emptyCore(), role: "declaration-name", declaration: { kind: "definition", definition: nextDefinition } } };
  const foreignNodes = new Map([[definition, foreignName], [nextDefinition, nextName]]);
  if (!omitted) input.types.signatures.push({ id: 2, declaration: nextDefinition,
    owner: { kind: "item", value: { owner: nextDefinition, node: 0 } }, composition: null, kind: "call",
    typeParameters: [], receiver: 5, parameters: [], result: 0 });
  const nodes = new Map([input.source.tree, checkedStatement, checkedCall, ...originals, input.source.tree.endOfFileToken].map(node => [node.id, node]));
  input.nodeOf = reference => reference.kind === "body" ? reference.value.body === bodyId ? nodes.get(reference.value.node) ?? null : null
    : reference.value.owner === ownerId ? nodes.get(reference.value.node) ?? null
      : reference.value.node === 0 ? foreignNodes.get(reference.value.owner) ?? null : null;
  input.declarationOf = selected => selected === ownerId ? { scope: emptyScope(), parameterCount: 0, endpoints: [] }
    : selected === definition ? { scope: emptyScope(), parameterCount: parameters.length, endpoints: [advertised, api] }
      : selected === items ? { scope: emptyScope(), parameterCount: 0, endpoints: [] } : null;
  replaceScopeInventory(input, [emptyScope(), emptyScope(), emptyScope(), emptyScope()]);
  if (form === "default") {
    const initializer = { ...emptyModuleBody(), body: initializerBody, owner: initializerOwner, signature: 2, completion: 2,
      root: { ...header(0), origin: foreignName.origin, kind: "NumericLiteral", text: "1", tokenFlags: [],
        tsonic: { ...typedValue(2), role: "value", value: { numerator: 1n, denominator: 1n, negativeZero: false } } } };
    const original = { ...header(0), origin: foreignName.origin, kind: "NumericLiteral", text: "1", tokenFlags: [],
      tsonic: { core: emptyCore(), role: "value", value: checkedValue(2),
        literal: { kind: "number", token: "1", value: { numerator: 1n, denominator: 1n, negativeZero: false } } } };
    const nodeOf = input.nodeOf;
    input.nodeOf = reference => reference.kind === "body" && reference.value.body === initializerBody && reference.value.node === 0
      ? original : nodeOf(reference);
    input.types.signatures.push({ id: 2, declaration: initializerOwner,
      owner: { kind: "body", value: { body: initializerBody, node: 0 } }, composition: null, kind: "call",
      typeParameters: [], receiver: null, parameters: [], result: 2 });
    const publication = [body, initializer];
    input.bodyOf = selected => publication.find(actual => actual.body === selected.body &&
      compareCaseValues(actual.bindings, selected.bindings)) ?? null;
  }
  return { body, input, call, decision, application, captured, parts, parameters, definition };
}

function expressionScenario(checked, typed, children, end, terms) {
  const body = emptyModuleBody();
  const statement = { ...header(1, 0), kind: "ExpressionStatement", expression: typed, tsonic: null };
  const originalStatement = { ...header(1, 0), kind: "ExpressionStatement", expression: checked, tsonic: null };
  const originalEnd = { ...header(end, 0), kind: "EndOfFile", tsonic: null };
  body.root.statements = nodeList([readyStatement(statement)]);
  body.root.endOfFileToken = { ...header(end, 0), kind: "EndOfFile", tsonic: null };
  const input = emptyVerificationInput(body, [originalStatement, checked, ...children, originalEnd]);
  input.source.tree.statements = nodeList([originalStatement]);
  input.source.tree.endOfFileToken = originalEnd;
  input.types.terms.push(...terms);
  return { body, input, checked, typed };
}

function conditionalScenario(disposition = "dynamic") {
  const selected = (identity, value, when) => ({ ...header(identity, 2), kind: "StringLiteral", text: value, tokenFlags: [],
    tsonic: { ...typedValue(2), role: "value", value, demand: disposition === "dynamic" || disposition === when
      ? { kind: "selected", control: 3, when } : { kind: "never", control: 3 } } });
  const whenTrue = selected(5, "yes", "true");
  const whenFalse = selected(7, "no", "false");
  const condition = { ...header(3, 2), kind: "TrueKeyword", tsonic: { ...typedValue(1), role: "value" } };
  const typed = { ...header(2, 1), kind: "ConditionalExpression", condition,
    questionToken: { ...header(4, 2), kind: "QuestionToken", tsonic: null }, whenTrue,
    colonToken: { ...header(6, 2), kind: "ColonToken", tsonic: null }, whenFalse,
    tsonic: { ...typedValue(2), selection: { kind: "conditional", control: 3, whenTrue: 5, whenFalse: 7, disposition } } };
  const checkedCondition = { ...header(3, 2), kind: "TrueKeyword",
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(1) } };
  const originalValue = (identity, value) => ({ ...header(identity, 2), kind: "StringLiteral", text: value, tokenFlags: [],
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(2), literal: { kind: "string", value } } });
  const checkedTrue = originalValue(5, "yes");
  const checkedFalse = originalValue(7, "no");
  const question = { ...header(4, 2), kind: "QuestionToken", tsonic: null };
  const colon = { ...header(6, 2), kind: "ColonToken", tsonic: null };
  const checked = { ...header(2, 1), kind: "ConditionalExpression", condition: checkedCondition, questionToken: question,
    whenTrue: checkedTrue, colonToken: colon, whenFalse: checkedFalse, tsonic: { core: emptyCore(), ...checkedValue(2) } };
  return expressionScenario(checked, typed, [checkedCondition, question, checkedTrue, colon, checkedFalse], 8,
    [{ kind: "primitive", primitive: "bool" }, { kind: "string" }]);
}

function operationScenario() {
  const exact = { numerator: 1n, denominator: 1n, negativeZero: false };
  const operand = { ...header(3, 2), kind: "NumericLiteral", text: "1", tokenFlags: [],
    tsonic: { ...typedValue(1), role: "value", value: exact } };
  const operation = { permissionScope: 0, decision: { kind: "selected",
    operation: { kind: "native-operator", operator: "+", carrier: "int32" }, operands: [1], result: 1, execution: { kind: "pure" } } };
  const typed = { ...header(2, 1), kind: "PrefixUnaryExpression", operator: "PlusToken", operand,
    tsonic: { ...typedValue(1), role: "value", operation: { kind: "decided", decision: operation } } };
  const checkedOperand = { ...header(3, 2), kind: "NumericLiteral", text: "1", tokenFlags: [],
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(1), literal: { kind: "number", token: "1", value: exact } } };
  const checked = { ...header(2, 1), kind: "PrefixUnaryExpression", operator: "PlusToken", operand: checkedOperand,
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(1) } };
  const fixture = expressionScenario(checked, typed, [checkedOperand], 4, [{ kind: "primitive", primitive: "int32" }]);
  fixture.body.scopes = [{ node: 0, parent: null, attributes: [] }];
  fixture.input.source.bodies[0].scopes = [{ node: 0, parent: null, attributes: [] }];
  return { ...fixture, operation, operand };
}

function binaryScenario(role = "arithmetic", token = "PlusToken") {
  const exact = { numerator: 1n, denominator: 1n, negativeZero: false };
  const original = identity => ({ ...header(identity, 2), kind: "NumericLiteral", text: "1", tokenFlags: [],
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(1), literal: { kind: "number", token: "1", value: exact } } });
  const value = identity => ({ ...header(identity, 2), kind: "NumericLiteral", text: "1", tokenFlags: [],
    tsonic: { ...typedValue(1), role: "value", value: exact } });
  const checkedLeft = original(3);
  const checkedRight = original(5);
  const operator = { ...header(4, 2), kind: token, tsonic: null };
  const phase = { ...typedValue(1), role };
  if (role === "arithmetic" || role === "comparison") phase.operation = { kind: "decided", decision: {
    permissionScope: null, decision: { kind: "selected", operation: { kind: "native-operator", operator: "+", carrier: "int32" },
      operands: [1, 1], result: 1, execution: { kind: "pure" } } } };
  if (role === "assignment") { phase.storage = 1; phase.calculation = null; phase.selection = null; }
  if (role === "short-circuit") phase.selection = { kind: "and", control: 3, right: 5, disposition: "right" };
  const typed = { ...header(2, 1), kind: "BinaryExpression", modifiers: null, left: value(3), type: null,
    operatorToken: operator, right: value(5), tsonic: phase };
  const checked = { ...header(2, 1), kind: "BinaryExpression", modifiers: null, left: checkedLeft, type: null,
    operatorToken: operator, right: checkedRight,
    tsonic: { core: emptyCore(), value: checkedValue(1), role,
      ...(role === "assignment" ? { target: { kind: "unavailable", reason: "not-provided", causes: [] } } : {}) } };
  return expressionScenario(checked, typed, [checkedLeft, operator, checkedRight], 6, [{ kind: "primitive", primitive: "int32" }]);
}

function nestedPartScenario(holder) {
  let fixture;
  let node;
  let install;
  if (holder === "calculation") {
    fixture = binaryScenario("assignment", "PlusEqualsToken");
    node = fixture.typed;
    install = operation => { node.tsonic.calculation = { kind: "decided", decision: operation }; };
  } else if (holder === "protocol") {
    fixture = argumentScenario("empty");
    node = fixture.body.root.statements.nodes[0].node.expression.arguments.nodes[0];
    install = operation => { node.tsonic.protocol.decision.steps = [{ role: "value", operation, callee: null }]; };
  } else {
    const body = emptyModuleBody();
    node = { ...header(2, 1), kind: "VariableDeclarationList", declarations: nodeList(),
      tsonic: { role: "using", asynchronous: false, protocols: [] } };
    const checked = { ...header(2, 1), kind: "VariableDeclarationList", declarations: nodeList(),
      tsonic: { core: emptyCore(), disposal: [available({ kind: "dispose", asynchronous: false, subject: 2, signature: 0 })] } };
    const typedStatement = { ...header(1, 0), kind: "VariableStatement", modifiers: null, declarationList: node, tsonic: null };
    const checkedStatement = { ...header(1, 0), kind: "VariableStatement", modifiers: null, declarationList: checked, tsonic: null };
    const end = { ...header(3, 0), kind: "EndOfFile", tsonic: null };
    body.root.statements = nodeList([readyStatement(typedStatement)]);
    body.root.endOfFileToken = end;
    const input = emptyVerificationInput(body, [checkedStatement, checked, end]);
    input.source.tree.statements = nodeList([checkedStatement]);
    input.source.tree.endOfFileToken = end;
    fixture = { body, input };
    install = operation => { node.tsonic.protocols = [{ kind: "decided", decision: { kind: "dispose", asynchronous: false,
      steps: [{ role: "dispose", operation, callee: null }], value: 0, completion: 0, sent: null, thrown: 0 } }]; };
  }
  const key = { kind: "text", value: "x" };
  const reference = { body: bodyId, node: node.id };
  const root = { kind: "body", value: reference };
  const provenance = { kind: "mapped", owner: root, key };
  const member = { key, origins: [provenance], readOrigins: [provenance], writeOrigins: [provenance], kind: "property",
    read: 0, write: 0, optional: false, readonly: false };
  const receiver = fixture.input.types.terms.length;
  fixture.input.types.terms.push({ kind: "shape", members: [member], indexes: [], calls: [], constructs: [] });
  const decision = { key, origins: [provenance], selectedDeclarations: [], primary: null, read: 0, write: 0,
    getter: null, setter: null, bindings: emptyBindings(), location: { kind: "data", check: { kind: "none" }, receiver: "in-place" } };
  const part = { part: 0, source: reference, destination: { root, path: [] }, member: decision, embedding: { kind: "identity" } };
  const operation = { permissionScope: null, decision: { kind: "selected",
    operation: { kind: "object-construction", parts: [part] }, operands: [], result: holder === "calculation" ? 1 : receiver, execution: { kind: "pure" } } };
  install(operation);
  const table = { receiver, members: [member], indexes: [], calls: [], constructs: [], accessors: [], constructors: [],
    completeness: { kind: "complete" } };
  const fact = { instance: { body: bodyId, bindings: { kind: "parametric" } }, occurrence: { kind: "construction-part",
    node: node.id, ordinal: 0, source: reference, destination: { root, path: [] }, part: 0 }, table };
  const queries = [];
  fixture.input.memberTableOf = (instance, occurrence) => {
    queries.push({ instance, occurrence });
    return isDeepStrictEqual(instance, fact.instance) && isDeepStrictEqual(occurrence, fact.occurrence) ? { inventory: fact.table } : null;
  };
  bodyScopes(fixture.input, fixture.body).push(emptyScope());
  return { ...fixture, node, fact, queries };
}


test("the original empty Typed body is valid and a changed origin is not", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  assertCompleteValue(verifyBody(input, body), []);
  body.root.origin = { ...body.root.origin, length: 1 };
  assertCompleteValue(verifyBody(input, body), [nodeViolation("origin-range", 0,
    "typed origin or lexical range does not retain the actual source interval")]);
});
test("exact annotated runtime ports include the owning operation projection and retire the second binding walk", () => {
  assertCompleteValue(Object.keys(product).sort(), ["admitDefaultInitializer", "bodyOccurrenceSlots", "callArgumentOperation", "chapterStatementSyntax", "chapterSyntaxSlots", "classConstructionOf",
    "defaultInitializerSlot", "defaultInitializerSyntax", "forwardedOverloadOf", "indexChapterSyntax", "isLayoutOperandBody", "layoutArgumentSlots", "layoutBindingOf", "layoutObservationOf", "memberSelectionKey", "rawValueTypeOf", "readChapterSyntaxSlot", "sameForwardedFormalResult", "synchronousForwardingOf", "tirBodySyntaxOf",
    "tirOperationsOf", "tupleArrayElementOperation", "verifyTir", "verifyTirModule", "visitConstructionPlacements"]);
});

test("operation projection retains the actual ready body domain", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  const instance = { body: body.body, bindings: body.bindings };
  assertCompleteValue(product.tirOperationsOf(input, instance), []);
  input.bodyOf = () => null;
  assert.throws(() => product.tirOperationsOf(input, instance), TypeError);
  const operation = operationScenario();
  const rows = product.tirOperationsOf(operation.input, { body: operation.body.body, bindings: operation.body.bindings });
  assert.equal(rows.length > 0, true);
  assert.equal(rows.every(row => row.node.body === operation.body.body && row.origin.module === moduleId), true);
});

test("the selected operation inventory follows its actual body and does not open detached defaults", async () => {
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    export function choose(flag: boolean = !false): boolean { return !flag; }
  `, ["choose"]);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok");
  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const reader = typed.value.verifierOf(input.snapshot.entryPoint);
  const declaration = reader.source.tree.statements.nodes[0];
  const select = identity => reader.module.bodies.find(body => body.body === identity && body.bindings.kind === "instantiated");
  const chosen = select(declaration.tsonic.body);
  const defaultBody = select(declaration.parameters.nodes[0].tsonic.initializer);
  for (const body of [chosen, defaultBody]) {
    assert.ok(body);
    const returned = body === defaultBody ? body.root : body.root.statements.nodes.at(-1).expression;
    const selected = product.tirOperationsOf(reader, { body: body.body, bindings: body.bindings });
    const unary = selected.filter(({ operation }) => operation.decision.operation.kind === "native-operator"
      && operation.decision.operation.operator === "!" && operation.decision.operation.carrier === "bool");
    assert.equal(unary.length, 1);
    assert.deepEqual(unary[0].node, { body: body.body, node: returned.id });
    assert.equal(unary[0].operation === returned.tsonic.operation.decision, true);
  }
});

test("the paid verification scope visitor stops before subsequent binding roles and never visits a foreign subject", () => {
  const body = emptyModuleBody();
  const foreign = { ...body };
  const original = { reason: "original scope refusal" };
  const run = (subject, maximum, consumerCut = false) => {
    const input = emptyVerificationInput(body);
    const supplied = input.bindingScopesOf;
    const roles = [];
    const rolePositions = [];
    let visited = 0;
    let active = false;
    input.bindingScopesOf = (target, candidate, visit) => {
      if (candidate !== body) return completeScopes(null);
      assert.notEqual(visit, null);
      active = true;
      const stop = visit(owner => {
        roles.push(owner);
        rolePositions.push(visited);
        return consumerCut ? original : null;
      });
      active = false;
      return stop === null ? supplied(target, candidate, visit) : { kind: "resource-stop", stop };
    };
    const result = product.verifyTir(input, request => {
      if (!active) return null;
      assert.equal(request.kind, "row");
      return ++visited > maximum ? original : null;
    })(subject);
    return { result, roles, rolePositions, visited };
  };
  const full = run(body, Infinity);
  assertCompleteValue(full.result, { kind: "complete", violations: [] });
  assert.equal(full.roles.length, 2);
  assert.equal(full.rolePositions[0] < full.rolePositions[1], true);
  const exact = run(body, full.visited);
  assertCompleteValue(exact, full);
  for (let maximum = 0; maximum < full.visited; maximum += 1) {
    const cut = run(body, maximum);
    assert.equal(cut.result.kind, "resource-stop");
    assert.equal(cut.result.stop === original, true);
    assert.equal(cut.visited, maximum + 1);
    assertCompleteValue(cut.rolePositions, full.rolePositions.filter(position => position <= maximum));
  }
  const consumer = run(body, Infinity, true);
  assert.equal(consumer.result.stop === original && consumer.visited === full.rolePositions[0], true);
  assertCompleteValue(consumer.roles, full.roles.slice(0, 1));
  const rejected = run(foreign, 0);
  assert.equal(rejected.visited, 0);
  assert.equal(rejected.result.violations.some(finding => finding.rule === "binding-vector-complete"), true);
});

test("body and chapter paid readers preserve the original refusal at every reached boundary", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    function callee(value: boolean = true): boolean { return value; }
    export function supplied(value: boolean): boolean { return callee(value); }
    export function omitted(): boolean { return callee(); }
  `, ["supplied", "omitted"]);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok");
  const typed = typeSourceBarrier(input, source.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const empty = [...typed.value.modules.values()].find(module => module.tree.kind === "checked-root");
  assert.ok(empty);
  assert.equal(empty.bodies.length, 0);
  const independent = typed.value.verifierOf(empty.module);
  assert.ok(independent);
  assert.deepEqual(verifyChapter(independent, empty), []);
  assert.deepEqual(checkTirVerifierAdmissionCuts(admitFixtureRead, product.verifyTirModule, independent, empty), ["bodyOf", "bindingScopesOf"]);
  const ready = typed.value.modules.get(input.snapshot.entryPoint);
  const readyEvidence = typed.value.verifierOf(input.snapshot.entryPoint);
  assert.equal(ready.tree.kind, "ready-root");
  assert.ok(readyEvidence);
  for (const name of ["supplied", "omitted"]) {
    const callable = ready.tree.root.statements.nodes.find(slot =>
      slot.kind === "ready-callable" && slot.node.name.text === name).node;
    const actual = ready.bodies.find(body => body.body === callable.tsonic.signatures[0].body && body.bindings.kind === "instantiated");
    assert.ok(actual);
    assert.deepEqual(verifyBody(readyEvidence, actual), []);
    const reads = checkTirBodyAdmissionCuts(admitFixtureRead, product.verifyTir, readyEvidence, actual);
    assert.equal(reads.includes("bodyOf"), true);
  }
  const member = memberScenario("construction");
  assert.deepEqual(verifyBody(member.input, member.body), []);
  assert.equal(checkTirBodyAdmissionCuts(admitFixtureRead, product.verifyTir, member.input, member.body).includes("memberTableOf"), true);
});

test("normal TIR verification rejects a crossed throw parenthesis and selected application endpoint", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const fixture = await loadFrontFixture();
  const source = analysisInput(fixture, "sdk-minimal", `
    function effect(): void { return; }
    function value(): boolean { return true; }
    export function explicit(): void { throw (void effect()); }
    export function ordinary(): void { throw ((value())); }`, ["explicit", "ordinary"]);
  const checked = captureSourceBarrier(source);
  assert.equal(checked.kind, "ok");
  const typed = typeSourceBarrier(source, checked.value, createAccount(source.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const input = typed.value.verifierOf(source.snapshot.entryPoint);
  const selected = input.module.bodies.filter(body => body.bindings.kind === "instantiated" && body.root.kind === "Block");
  const explicit = selected.find(body => body.root.statements.nodes[0]?.expression?.expression?.kind === "VoidExpression");
  const ordinary = selected.find(body => body.root.statements.nodes[0]?.expression?.expression?.kind === "ParenthesizedExpression");
  const voidCall = explicit.root.statements.nodes[0].expression.expression.expression;
  assert.deepEqual(verifyBody(input, explicit), []);
  assert.deepEqual(verifyBody(input, ordinary), []);
  checkTirBodyAdmissionCuts(admitFixtureRead, product.verifyTir, input, ordinary);
  for (const [crossing, detail] of [
    ["parenthesis", "a throw parenthesis does not retain its actual child value endpoint"],
    ["application", "a throw must retain its actual selected operand endpoint"],
    ["effect-only", "a throw operand cannot be an effect-only completion"],
  ]) {
    const forged = structuredClone(ordinary);
    const statement = forged.root.statements.nodes[0];
    const outer = statement.expression;
    const inner = outer.expression;
    const operand = inner.expression;
    if (crossing === "parenthesis") inner.tsonic.type = inner.tsonic.convertedType = voidCall.tsonic.type;
    else {
      operand.tsonic.application.decision.callee.decision.result = voidCall.tsonic.type;
      if (crossing === "effect-only") for (const occurrence of [outer, inner, operand])
        occurrence.tsonic.type = occurrence.tsonic.convertedType = voidCall.tsonic.type;
    }
    const violations = verifyBody(input, forged);
    assert.equal(violations.some(row => row.rule === "operation-type" && row.site.node === statement.id
      && row.detail[0]?.value === detail), true, crossing);
  }
});

test("actual wide typed modules admit one independent membership vector and exactly one key per checked body", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { publicationMembership } = await import("../../packages/host/dist/ir-tir/verify-instances.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const { accountFailure, createAccount, refuseAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
  const fixture = await loadFrontFixture();
  for (const count of [4, 16, 64]) {
    const requested = Array.from({ length: count }, (_, ordinal) => `f${ordinal.toString().padStart(2, "0")}`);
    const text = requested.map(name => `export function ${name}(value: boolean): boolean { return value; }`).join("\n");
    const source = analysisInput(fixture, "sdk-minimal", text, requested);
    const checked = captureSourceBarrier(source);
    assert.equal(checked.kind, "ok");
    const typed = typeSourceBarrier(source, checked.value, createAccount(source.limits.dataflow));
    assert.equal(typed.kind, "ok", `width ${count}`);
    const input = typed.value.verifierOf(source.snapshot.entryPoint);
    const bodies = input.module.bodies;
    assert.equal(bodies.length, 2 * (count + 1));
    assert.equal(bodies.every(body => body.bindings.kind === "parametric" ||
      Object.values(body.bindings.bindings).every(family => family.length === 0)), true);
    assert.equal(new Set(bodies.map(body => body.body)).size, count + 1);
    const rowWork = body => 2 + body.body.length + (body.bindings.kind === "parametric" ? 0 : 1);
    const keyEntries = body => body.bindings.kind === "parametric" ? 1 : 6;
    const vectorWork = bodies.reduce((total, body) => total + rowWork(body), 0);
    const vectorEntries = bodies.reduce((total, body) => total + keyEntries(body), 0);
    const limits = { maximumWork: 2 * vectorWork, maximumResultEntries: 1 + bodies.length + 2 * vectorEntries };
    function run(allowance, subjects = bodies) {
      const reads = [];
      const findings = [];
      const inventory = new Proxy(bodies, { get(rows, property) {
        if (typeof property === "string" && /^\d+$/u.test(property)) reads.push(Number(property));
        return Reflect.get(rows, property);
      } });
      const account = createAccount(allowance);
      const observe = { ...input, module: { ...input.module, bodies: inventory } };
      const membership = publicationMembership(observe, tirReadyReadAdmission(account));
      assert.deepEqual(reads, []);
      let stop = null;
      for (const body of subjects) {
        stop = membership(body, rule => findings.push(rule));
        if (stop !== null) break;
      }
      const { work, entries } = InvocationAccount.stateOf(account);
      return { reads, stop, findings, work, entries, account };
    }
    const exact = run(limits);
    assert.equal(exact.stop, null);
    assert.deepEqual(exact.findings, []);
    assert.equal(exact.work, limits.maximumWork);
    assert.equal(exact.entries, limits.maximumResultEntries);
    assert.deepEqual(exact.reads, bodies.map((_, ordinal) => ordinal));
    let work = 0;
    let entries = 1;
    for (const [position, body] of bodies.entries()) {
      const beforeRow = run({ ...limits, maximumWork: work });
      assert.equal(beforeRow.stop === accountFailure(beforeRow.account), true);
      assert.notEqual(beforeRow.stop, null);
      assert.deepEqual(beforeRow.reads, exact.reads.slice(0, position));
      const beforeRetain = run({ ...limits, maximumResultEntries: entries + keyEntries(body) });
      assert.equal(beforeRetain.stop === accountFailure(beforeRetain.account), true);
      assert.notEqual(beforeRetain.stop, null);
      assert.deepEqual(beforeRetain.reads, exact.reads.slice(0, position + 1));
      work += rowWork(body);
      entries += keyEntries(body) + 1;
    }
    assert.deepEqual(run({ ...limits, maximumResultEntries: 0 }).reads, []);
    for (const field of ["maximumWork", "maximumResultEntries"]) {
      const missing = run({ ...limits, [field]: limits[field] - 1 });
      assert.equal(missing.stop === accountFailure(missing.account), true);
      assert.notEqual(missing.stop, null);
      assert.deepEqual(missing.reads, exact.reads);
    }
    const crossed = run(limits, [{ ...bodies[0] }]);
    assert.equal(crossed.stop, null);
    assert.deepEqual(crossed.findings, ["template-shared-once"]);
    const stopped = createAccount(limits);
    const original = refuseAccount(stopped, { kind: "refused", diagnostics: [] });
    const unread = new Proxy({}, { get() { assert.fail("No verification input is opened after the original stop."); } });
    const verify = product.verifyTir(unread, tirReadyReadAdmission(stopped));
    assert.equal(verify(unread).stop === original, true);
  }
});


test("a call-shaped declaration key carries syntax only and publishes no checked runtime call", checkCallShapedComputedDeclarationName);

test("the declaration-name owner compares the exact original key and cause relation without authorizing other contexts", async () => {
  const { verifyDeclarationNames } = await import("../../packages/host/dist/ir-tir/verify-instances.js");
  const fixture = key => {
    const expression = { ...header(2, 1), kind: "Identifier", text: "key", tsonic: { role: "declaration-name-expression" } };
    const name = { ...header(1, 0), kind: "ComputedPropertyName", expression, tsonic: { kind: "declaration", key } };
    const parent = { ...header(0), kind: "PropertySignature", modifiers: null, name, postfixToken: null, type: null,
      initializer: null, tsonic: { definition: ownerId, storage: 0, initializer: null, attributes: [] } };
    const checkedExpression = { ...expression, tsonic: { core: emptyCore(), role: "value", value: checkedValue(),
      resolution: { kind: "definition", definition: ownerId, aliases: [] } } };
    const checkedName = { ...name, expression: checkedExpression, tsonic: { core: emptyCore(), key } };
    const checkedParent = { ...parent, name: checkedName, tsonic: { core: emptyCore(), parent: null, attributes: [],
      memory: available(null), declaration: { kind: "definition", definition: ownerId }, declaredType: available(0), inferredTypeBound: null, initializer: null } };
    const nodes = [parent, name, expression];
    const originals = new Map([checkedParent, checkedName, checkedExpression].map(node => [node.id, node]));
    const findings = [];
    const verify = () => {
      findings.length = 0;
      verifyDeclarationNames(nodes, originals, { read: () => null, test: () => null, stop: () => null }, () => null,
        (rule, node, detail) => findings.push({ rule, node: node.id, detail }));
      return findings;
    };
    return { parent, name, expression, checkedParent, checkedName, nodes, originals, verify };
  };
  const number = { kind: "number", value: { numerator: 0n, denominator: 1n, negativeZero: false } };
  const keys = [{ kind: "text", value: "" }, { kind: "symbol", declaration: ownerId }, number];
  for (const key of keys) {
    const current = fixture(available(key));
    assert.deepEqual(current.verify(), []);
    for (const other of keys.filter(candidate => candidate !== key)) {
      current.name.tsonic.key = available(other);
      assert.equal(current.verify().some(finding => finding.rule === "occurrence-role"), true);
    }
    current.name.tsonic.key = available(key.kind === "text" ? { ...key, value: "other" }
      : key.kind === "symbol" ? { ...key, declaration: "D[M[P[p];m];other]" }
        : { ...key, value: { ...key.value, negativeZero: true } });
    assert.equal(current.verify().some(finding => finding.rule === "occurrence-role"), true);
  }
  const causes = capturedCauses(moduleId, ownerId, bodyId);
  const original = { kind: "unavailable", reason: "checker-error", causes };
  const unavailable = fixture(original);
  assert.deepEqual(unavailable.verify(), []);
  for (const changed of [
    { ...original, reason: "not-provided" }, { ...original, causes: [] },
    { ...original, causes: [...causes].reverse() }, { ...original, causes: new Array(causes.length) }, available(keys[0]),
  ]) {
    unavailable.name.tsonic.key = changed;
    assert.equal(unavailable.verify().some(finding => finding.rule === "occurrence-role"), true);
  }
  for (const change of ["missing", "kind", "parent-null", "parent-missing", "parent-kind", "checked-name", "typed-name", "typed-parent", "id"]) {
    const current = fixture(available(keys[0]));
    if (change === "missing") current.originals.delete(current.name.id);
    if (change === "kind") current.checkedName.kind = "Identifier";
    if (change === "parent-null") current.checkedName.parent = null;
    if (change === "parent-missing") current.originals.delete(current.checkedParent.id);
    if (change === "parent-kind") current.checkedParent.kind = "PropertyDeclaration";
    if (change === "checked-name") current.checkedParent.name = current.expression;
    if (change === "typed-name") current.parent.name = current.expression;
    if (change === "typed-parent") current.name.parent = null;
    if (change === "id") current.checkedParent.id = 99;
    assert.equal(current.verify().some(finding => finding.rule === "occurrence-role"), true, change);
  }
  for (const payload of [null, { type: 0 }, typedValue()]) {
    const current = fixture(available(keys[0]));
    current.expression.tsonic = payload;
    assert.equal(current.verify().length !== 0, payload !== null);
  }
  const orphan = fixture(available(keys[0]));
  orphan.name.tsonic = { kind: "constant", key: keys[0] };
  assert.equal(orphan.verify().some(finding => finding.rule === "occurrence-role"), true);
  const repeated = fixture(available(keys[0]));
  const shared = { ...header(3, 2), kind: "Identifier", text: "key", tsonic: { role: "declaration-name-expression" } };
  Object.assign(repeated.expression, { kind: "PropertyAccessExpression", expression: shared, name: shared, questionDotToken: null });
  repeated.nodes.push(shared);
  assert.deepEqual(repeated.verify(), [], "the key-role relation visits shared syntax once; structural identity remains the structure verifier's obligation");
});

test("an executing parameter never borrows the bodyless absence of a local or passing decision", () => {
  for (const field of ["local", "passing"]) {
    const fixture = genericFunctionScenario();
    const body = fixture.functionTemplate;
    const input = fixture.inputFor(body);
    assertCompleteValue(verifyBody(input, body), []);
    body.params[0].tsonic[field] = null;
    assert.equal(verifyBody(input, body).some(finding => finding.rule === "parameter-order"), true, field);
  }
});

test("bodyless parameter verification retains the exact checked formal, selected endpoint and separate receiver", async () => {
  const { verifyBodylessParameters } = await import("../../packages/host/dist/ir-tir/verify-instances.js");
  const fixture = () => {
    const current = nestedDeclarationScenario(false);
    const parent = current.body.root.statements.nodes[0].node;
    const checked = current.input.source.tree.statements.nodes[0];
    const parameter = parent.parameters.nodes[0];
    const original = checked.parameters.nodes[0];
    parent.body = null;
    parent.tsonic.template = null;
    checked.body = null;
    checked.tsonic.body = null;
    checked.tsonic.signatures = checked.tsonic.signatures.map(endpoint => ({ ...endpoint, body: null }));
    parameter.tsonic.local = null;
    original.tsonic.declaration = { kind: "definition", definition: parameter.tsonic.declaration };
    const originals = new Map([[parent.id, checked], [parameter.id, original]]);
    const findings = [];
    const verify = () => {
      findings.length = 0;
      verifyBodylessParameters(current.input, [parent], originals, (rule, node, detail) => findings.push({ rule, node: node.id, detail }));
      return findings;
    };
    return { ...current, parent, checked, parameter, original, originals, signature: current.input.types.signatures[1], verify };
  };
  assert.deepEqual(fixture().verify(), []);
  for (const change of ["no-endpoint", "signature", "signature-owner", "formal-owner", "formal-type", "passing", "role", "default-initializer",
    "missing-header", "foreign-header", "checked-owner", "checked-local", "checked-initializer", "initializer", "unavailable-type", "null-type", "local", "null-passing", "extra-formal"]) {
    const current = fixture();
    if (change === "no-endpoint") current.checked.tsonic.signatures = [];
    if (change === "signature") current.input.types.signatures[1] = undefined;
    if (change === "signature-owner") current.signature.declaration = ownerId;
    if (change === "formal-owner") current.signature.parameters[0].declaration = ownerId;
    if (change === "formal-type") current.signature.parameters[0].type = 0;
    if (change === "passing") current.signature.parameters[0].passing = "move";
    if (change === "role") current.signature.parameters[0].kind = "optional";
    if (change === "default-initializer") current.signature.parameters[0].initializer = bodyId;
    if (change === "missing-header") current.checked.parameters.nodes = [];
    if (change === "foreign-header") current.parameter.id = 99;
    if (change === "checked-owner") current.original.tsonic.parent = ownerId;
    if (change === "checked-local") current.original.tsonic.declaration = { kind: "local", local: { body: bodyId, local: 0 } };
    if (change === "checked-initializer") current.original.tsonic.initializer = bodyId;
    if (change === "initializer") current.parameter.initializer = current.parameter.name;
    if (change === "unavailable-type") current.original.tsonic.declaredType = { kind: "unavailable", reason: "not-provided", causes: [] };
    if (change === "null-type") current.original.tsonic.declaredType = available(null);
    if (change === "local") current.parameter.tsonic.local = { body: bodyId, local: 0 };
    if (change === "null-passing") current.parameter.tsonic.passing = null;
    if (change === "extra-formal") current.signature.parameters.push(current.signature.parameters[0]);
    assert.equal(current.verify().some(finding => finding.rule === "parameter-order"), true, change);
  }
  const receiver = fixture();
  receiver.parameter.tsonic.role = "this";
  receiver.signature.receiver = receiver.parameter.tsonic.storage;
  receiver.signature.parameters = [];
  assert.deepEqual(receiver.verify(), []);
  receiver.signature.receiver = 0;
  assert.equal(receiver.verify().some(finding => finding.rule === "parameter-order"), true);
  const uncomputed = fixture();
  uncomputed.originals.delete(uncomputed.parent.id);
  assert.deepEqual(uncomputed.verify(), []);
});

test("the member selection key separates two selections that differ in any one field, and is total over lists with holes", () => {
  const owner = "D[M[P[p];m];owner]";
  const other = "D[M[P[p];m];other]";
  const body = "B[D[M[P[p];m];owner];function;0]";
  const endpoint = { declaration: owner, role: "advertised", signature: 0, body };
  const rigid = { kind: "rigid", parameter: typeParameterDeclaration(owner, 0) };
  const vector = changes => ({ classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [], ...changes });
  const accessor = { signature: 0, bindings: vector({}) };
  const base = { decision: { key: { kind: "text", value: "x" }, origins: [{ kind: "declared", declaration: owner }],
    selectedDeclarations: [owner], primary: owner, read: 0, write: 0, getter: null, setter: null, bindings: vector({}),
    location: { kind: "data", check: { kind: "none" }, receiver: "in-place" } }, getter: accessor, setter: null };
  const decisionChanges = [
    { key: { kind: "text", value: "y" } }, { key: { kind: "symbol", declaration: owner } },
    { key: { kind: "number", value: { numerator: 0n, denominator: 1n, negativeZero: false } } },
    { key: { kind: "number", value: { numerator: 0n, denominator: 1n, negativeZero: true } } },
    { origins: [] }, { origins: [{ kind: "declared", declaration: other }] }, { origins: [{ kind: "class-prototype", owner }] },
    { origins: [{ kind: "mapped", owner: { kind: "body", value: { body, node: 0 } }, key: { kind: "text", value: "x" } }] },
    { origins: [{ kind: "mapped", owner: { kind: "item", value: { owner, node: 0 } }, key: { kind: "text", value: "x" } }] },
    { selectedDeclarations: [] }, { selectedDeclarations: [other] }, { primary: null }, { read: null }, { read: 1 }, { write: null }, { write: 1 },
    { getter: endpoint }, { setter: endpoint }, { bindings: vector({ classBindings: [rigid] }) }, { bindings: vector({ methodBindings: [rigid] }) },
    { bindings: vector({ capturedBindings: [rigid] }) }, { bindings: vector({ selfBindings: [{ kind: "rigid", owner }] }) },
    { location: { kind: "accessor" } }, { location: { kind: "data", check: { kind: "none" }, receiver: "by-reference" } },
    { location: { kind: "data", check: { kind: "required", failure: "unwind" }, receiver: "in-place" } },
    { location: { kind: "data", check: { kind: "required", failure: "abort" }, receiver: "in-place" } },
  ];
  const accessorChanges = [
    { signature: 1 }, { bindings: vector({ classBindings: [rigid] }) }, { bindings: vector({ methodBindings: [rigid] }) },
    { bindings: vector({ capturedBindings: [rigid] }) }, { bindings: vector({ selfBindings: [{ kind: "rigid", owner }] }) },
  ];
  const variants = [
    ...decisionChanges.map(change => ({ ...base, decision: { ...base.decision, ...change } })),
    ...accessorChanges.map(change => ({ ...base, getter: { ...accessor, ...change } })),
    { ...base, getter: null }, { ...base, setter: accessor }, { ...base, getter: null, setter: accessor },
  ];
  const keys = [base, ...variants].map(member => JSON.stringify(product.memberSelectionKey(member),
    (_name, value) => typeof value === "bigint" ? `${value}n` : value));
  assert.equal(new Set(keys).size, keys.length, "every one-field change gives a different key");
  assert.equal(keys.length, 1 + decisionChanges.length + accessorChanges.length + 3);
  assertCompleteValue(product.memberSelectionKey(structuredClone(base)), product.memberSelectionKey(base));
  const holes = structuredClone(base);
  holes.decision.origins = new Array(2);
  holes.decision.selectedDeclarations = new Array(1);
  holes.getter.bindings = vector({ classBindings: new Array(1) });
  const holed = product.memberSelectionKey(holes);
  assertCompleteValue(holed[0][1], [null, null]);
  assertCompleteValue(holed[0][2], [null]);
  assertCompleteValue(holed[6][1], [[null], [], [], []]);
  assert.equal(holed[6].length, 2);
});

test("the binding vector key encodes each position of each family on its own, a hole included", () => {
  const owner = "D[M[P[p];m];owner]";
  const other = "D[M[P[p];m];other]";
  const empty = { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] };
  const typeBindings = () => [{ kind: "rigid", parameter: typeParameterDeclaration(owner, 0) },
    { kind: "rigid", parameter: typeParameterDeclaration(other, 3) },
    { kind: "bound", parameter: typeParameterDeclaration(owner, 0), type: 0 }];
  const members = {
    classBindings: typeBindings(), methodBindings: typeBindings(), capturedBindings: typeBindings(),
    selfBindings: [{ kind: "rigid", owner }, { kind: "rigid", owner: other }, { kind: "bound", owner, type: 0 }],
  };
  const selection = bindings => ({ decision: { key: { kind: "text", value: "x" }, origins: [], selectedDeclarations: [], primary: null, read: 0, write: 0,
    getter: null, setter: null, bindings, location: { kind: "data", check: { kind: "none" }, receiver: "in-place" } }, getter: null, setter: null });
  const key = bindings => JSON.stringify(product.memberSelectionKey(selection(bindings)), (_name, value) => typeof value === "bigint" ? `${value}n` : value);
  const holed = (...values) => { const list = new Array(values.length); values.forEach((value, index) => { if (value !== undefined) list[index] = value; }); return list; };
  for (const family of Object.keys(members)) {
    const [a, b] = members[family];
    const vector = list => ({ ...empty, [family]: list });
    assert.notEqual(key(vector(holed(undefined, a))), key(vector(holed(a, undefined))), `${family}: mixed holes at different positions`);
    assert.equal(key(vector(holed(undefined, a))), key(vector(holed(undefined, structuredClone(a)))), `${family}: the same holes and members`);
    assert.notEqual(key(vector(holed(undefined, a))), key(vector(holed(undefined, b))), `${family}: the same position with a different owner`);
    assert.notEqual(key(vector([a, b])), key(vector([b, a])), `${family}: the same members at different positions`);
    assert.equal(key(vector([a, b])), key(vector(structuredClone([a, b]))), `${family}: identical vectors give equal keys`);
    assert.notEqual(key(vector(holed(undefined))), key(empty), `${family}: a hole is not an empty list`);
  }
  assert.notEqual(key({ ...empty, classBindings: holed(undefined) }), key({ ...empty, methodBindings: holed(undefined) }), "a hole in class bindings against a hole in method bindings");
});

test("native syntax comparison checks every declared ordinary field without discovering object properties", () => {
  const makeSyntax = (kind, id, properties) => ({ ...header(id), kind, ...properties, tsonic: null });
  const makeRows = (count, absent, reverse) => syntaxConstructorInputs(makeSyntax, nodeList, count, absent, reverse);
  const canonical = new Map(makeRows(1, false, false).map(row => [row.node.kind, row.node]));
  const alternateNode = (node, kinds) => {
    const kind = kinds.find(candidate => candidate !== node.kind);
    const selected = canonical.get(kind);
    assert.equal(selected !== undefined, true, `complete independent constructor for ${kind}`);
    return selected;
  };
  const rows = [[0, true, false], [0, false, false], [1, false, false], [3, false, false], [3, false, true]]
    .flatMap(([count, absent, reverse]) => makeRows(count, absent, reverse));
  for (const node of canonical.values()) {
    const fields = syntaxFieldMutations.get(node.kind);
    if (fields.some(field => field.name.startsWith("tokenFlags."))) rows.push({ node: { ...node, tokenFlags: ["Scientific", "Unterminated"] } });
    if (fields.some(field => field.name.startsWith("templateFlags."))) rows.push({ node: { ...node, templateFlags: ["Scientific", "Unterminated"] } });
  }
  const source = canonical.get("SourceFile");
  rows.push({ node: { ...canonical.get("ImportClause"), phaseModifier: "TypeKeyword" } });
  rows.push({ node: { ...source, commentDirectives: [{ kind: "ExpectError", loc: { pos: 1, end: 2 } }],
    pragmas: [{ kind: "SingleLineCommentTrivia", pos: 3, end: 4, hasTrailingNewLine: false, name: "reference",
      args: [{ name: "first", value: { pos: 5, end: 6, name: "path", value: "one" } },
        { name: "second", value: { pos: 7, end: 8, name: "types", value: "two" } }] }],
    checkJsDirective: { enabled: true, range: { kind: "SingleLineCommentTrivia", pos: 9, end: 10, hasTrailingNewLine: true } } } });
  const kinds = [...canonical.keys()];
  assert.equal(kinds.length, syntaxFieldMutations.size, "the actual independent constructor and declared-field families agree completely");
  const exercised = new Set();
  const headerFields = (kind, fields) => kind !== "Parameter" && kind !== "BindingElement" ? fields
    : fields.filter(field => !field.name.startsWith("initializer."));
  for (const { node } of rows) {
    const fields = syntaxFieldMutations.get(node.kind);
    assert.equal(fields !== undefined, true, `${node.kind}: complete field relation`);
    assert.equal(sameSyntaxFields(node, { ...node }), true, `${node.kind}: complete equal ordinary payload`);
    assert.equal(sameSyntaxFields(node, { ...node, id: 900, parent: 800, loc: { pos: 1, end: 2 },
      origin: { module: "M[P[other];other]", start: 3, length: 4, derived: [] }, tsonic: null }), true,
    `${node.kind}: independently verified headers are not ordinary syntax fields`);
    assert.equal(sameSyntaxFields(node, canonical.get(kinds[(kinds.indexOf(node.kind) + 1) % kinds.length])), false,
      `${node.kind}: different actual syntax constructor`);
    for (const field of headerFields(node.kind, fields)) {
      if (!field.when(node)) continue;
      const changed = field.change(node, alternateNode);
      assert.equal(sameSyntaxFields(node, changed), false, `${node.kind}/${field.name}: genuine declared-field mismatch`);
      assert.equal(sameSyntaxFields(changed, node), false, `${node.kind}/${field.name}: complete opposite orientation`);
      exercised.add(`${node.kind}/${field.name}`);
    }
  }
  const required = [...syntaxFieldMutations].flatMap(([kind, fields]) => headerFields(kind, fields).map(field => `${kind}/${field.name}`)).sort();
  assertCompleteValue([...exercised].sort(), required, "every contract-derived field mutation has an actual complete fixture");
  const flagged = { ...source, flags: ["Let", "Const"] };
  assert.equal(sameSyntaxFields(source, flagged), false);
  assert.equal(sameSyntaxFields(flagged, { ...flagged, flags: ["Let", "Const"] }), true);
  assert.equal(sameSyntaxFields(flagged, { ...flagged, flags: ["Const", "Let"] }), false);
  const sparse = { ...flagged, flags: new Array(2) };
  assert.equal(sameSyntaxFields(sparse, flagged), false);
  assert.equal(sameSyntaxFields(flagged, sparse), false);
});

test("native named-entry comparison rejects missing or duplicate keys on either supplied side", () => {
  const body = emptyModuleBody();
  const entries = [
    { name: "first", value: { pos: 0, end: 1, name: "path", value: "one" } },
    { name: "second", value: { pos: 2, end: 3, name: "types", value: "two" } },
  ];
  const root = args => ({ ...body.root, pragmas: [{ kind: "SingleLineCommentTrivia", pos: 0, end: 4,
    hasTrailingNewLine: false, name: "reference", args }] });
  const valid = root(entries);
  assert.equal(sameSyntaxFields(valid, root([...entries].reverse())), true, "named entries have canonical key identity, not input insertion order");
  for (const invalid of [[entries[0], entries[0]], new Array(2)]) {
    assert.equal(sameSyntaxFields(valid, root(invalid)), false);
    assert.equal(sameSyntaxFields(root(invalid), valid), false);
  }
});


const invocationReference = { body: bodyId, node: 4 };
const invocationSource = { kind: "body", value: invocationReference };
const invocationContext = { occurrence: invocationReference, origin: origin(), bindings: emptyBindings() };
const invocationEvidence = { ...typeEvidence({ kind: "dynamic" }), component: invocationSource };
const invocationKey = { kind: "text", value: "field" };
const invocationMemberOrigin = { kind: "mapped", owner: invocationSource, key: invocationKey };
const invocationEndpoint = { declaration: ownerId, role: "advertised", signature: 0, body: bodyId };
const savedInvocationCases = [
  ["embed", { context: invocationContext, from: invocationEvidence, to: invocationEvidence, role: "return" }],
  ["domain-fit", { context: invocationContext, value: invocationEvidence, domain: invocationEvidence }],
  ["memory-equivalent", { context: invocationContext, left: invocationEvidence, right: invocationEvidence }],
  ["member", { context: invocationContext, receiver: invocationEvidence, key: invocationKey, access: "read", origins: [invocationMemberOrigin] }],
  ["index", { context: invocationContext, receiver: invocationEvidence, key: invocationEvidence, access: "write", result: 0 }],
  ["construct-literal", { context: invocationContext, construction: "object", parts: [
    { kind: "element", occurrence: invocationReference, value: invocationEvidence },
    { kind: "property", occurrence: invocationReference, key: invocationKey, value: invocationEvidence },
    { kind: "spread", occurrence: invocationReference, value: invocationEvidence },
  ], destination: invocationEvidence, result: invocationEvidence }],
  ["candidate", { context: invocationContext, kind: "call", callee: invocationEvidence, receiver: invocationEvidence,
    typeArguments: [invocationEvidence], arguments: [{ occurrence: invocationReference, kind: "spread", value: invocationEvidence,
      tuple: [invocationEvidence] }], candidates: [{ ordinal: 0, declaration: ownerId, advertised: invocationEndpoint, advertisedSignature: 0,
      api: { ...invocationEndpoint, role: "api-body" }, apiSignature: 0, bindings: emptyBindings(), conditionalFailure: null }] }],
  ["operator", { context: invocationContext, operator: "+", operands: [invocationEvidence], permissionScope: invocationReference }],
  ["literal-fit", { context: invocationContext, literal: { kind: "bigint", token: "1208925819614629174706176n", value: 1208925819614629174706176n }, destination: invocationEvidence }],
  ["protocol", { context: invocationContext, kind: "delegate", asynchronous: true, subject: invocationEvidence,
    operands: [invocationEvidence], completion: invocationEvidence, yielded: invocationEvidence, sent: invocationEvidence, thrown: invocationEvidence }],
  ["refinement", { context: invocationContext, source: invocationEvidence, checked: invocationEvidence }],
  ["library", { context: invocationContext, declaration: ownerId, receiver: invocationEvidence, arguments: [invocationEvidence], result: invocationEvidence }],
  ["core", { context: invocationContext, captured: emptyCore(), declaration: ownerId, operands: [invocationEvidence],
    result: invocationEvidence, permissionScope: invocationReference }],
];

const checkSavedInvocation = (rule, input) => {
  const fixture = operationScenario();
  const context = { occurrence: { body: bodyId, node: 2 }, origin: origin(), bindings: emptyBindings() };
  fixture.typed.tsonic.operation = { kind: "deferred", deferred: { invocation: { rule, input: { ...input, context } }, result: 1 } };
  replaceScopeInventory(fixture.input, Array.from({ length: rule === "candidate" ? 4 : 3 }, emptyScope));
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
};

for (const [rule, input] of savedInvocationCases) {
  test(`the structural verifier retains supplied ${rule} data without executing its semantic rule`, () => {
    checkSavedInvocation(rule, input);
  });
  const nullable = rule === "construct-literal" ? ["destination"] : rule === "protocol" ? ["subject", "completion", "yielded", "sent"]
    : rule === "candidate" || rule === "library" ? ["receiver"] : [];
  for (const field of nullable) {
    test(`a saved ${rule} value retains its actual absent ${field}`, () => {
      checkSavedInvocation(rule, { ...input, [field]: null });
    });
  }
}

test("a saved candidate's ordinary argument has a genuine null tuple, not a guessed spread", () => {
  const [, input] = savedInvocationCases.find(([rule]) => rule === "candidate");
  checkSavedInvocation("candidate", { ...input, arguments: [{ ...input.arguments[0], kind: "value", tuple: null }] });
});


test("actual source/publication/table/scopes yield the complete valid verifier vector", () => {
  const body = emptyModuleBody();
  assertCompleteValue(verifyBody(emptyVerificationInput(body), body), []);
});

test("source preservation distinguishes an unlabelled switch break from its enclosing loop continue", async () => {
  const { verifySourcePreservation } = await import("../../packages/host/dist/ir-tir/verify.js");
  const body = emptyModuleBody();
  const target = node => ({ body: body.body, node });
  const transfer = (id, kind, node) => ({ ...header(id, 7), kind, label: null, tsonic: { target: target(node) } });
  const stop = transfer(8, "BreakStatement", 4);
  const next = transfer(9, "ContinueStatement", 1);
  const branch = { ...header(7, 6), kind: "DefaultClause", expression: null, statements: nodeList([stop, next]), tsonic: null };
  const choice = { ...header(4, 3), kind: "SwitchStatement", expression: { ...header(5, 4), kind: "TrueKeyword", tsonic: typedValue() },
    caseBlock: { ...header(6, 4), kind: "CaseBlock", clauses: nodeList([branch]), tsonic: null }, tsonic: null };
  const loop = { ...header(1, 0), kind: "WhileStatement", expression: { ...header(2, 1), kind: "TrueKeyword", tsonic: typedValue() },
    statement: { ...header(3, 1), kind: "Block", statements: nodeList([choice]), multiLine: false, tsonic: null }, tsonic: null };
  body.root.statements = nodeList([readyStatement(loop)]);
  body.root.endOfFileToken = { ...header(10, 0), kind: "EndOfFile", tsonic: null };
  const { source, module } = emptyVerificationInput(body);
  source.tree.statements = { ...body.root.statements, nodes: structuredClone(body.root.statements.nodes.map(slot => slot.node)) };
  source.tree.endOfFileToken = { ...body.root.endOfFileToken };
  const authored = source.tree.statements.nodes[0];
  authored.expression.tsonic = { core: emptyCore(), role: "value", value: checkedValue(0) };
  const authoredSwitch = authored.statement.statements.nodes[0];
  authoredSwitch.expression.tsonic = { core: emptyCore(), role: "value", value: checkedValue(0) };
  for (const control of authoredSwitch.caseBlock.clauses.nodes[0].statements.nodes) control.tsonic = null;
  const boundary = { original: source.bodies[0], nestedRoots: new Set(), headers: [] };
  const verify = () => {
    const findings = [];
    verifySourcePreservation(body, source, module, boundary, (rule, node) => findings.push([rule, node?.id]));
    return findings;
  };
  assert.deepEqual(verify(), []);
  stop.tsonic = { target: target(loop.id) };
  next.tsonic = { target: target(choice.id) };
  assert.deepEqual(verify(), [["node-reference", stop.id], ["node-reference", next.id]]);
});

test("source preservation checks a labelled break against the actual checked label occurrence", async () => {
  const { verifySourcePreservation } = await import("../../packages/host/dist/ir-tir/verify.js");
  const body = emptyModuleBody();
  const target = node => ({ body: body.body, node });
  const name = (id, parent, text, declaration) =>
    ({ ...header(id, parent), kind: "Identifier", text, tsonic: { role: "label", target: target(declaration) } });
  const stop = { ...header(7, 6), kind: "BreakStatement", label: name(8, 7, "outer", 1), tsonic: { target: target(1) } };
  const inner = { ...header(4, 3), kind: "LabeledStatement", label: name(5, 4, "inner", 4), tsonic: { target: target(4) },
    statement: { ...header(6, 4), kind: "Block", statements: nodeList([stop]), multiLine: false, tsonic: null } };
  const outer = { ...header(1, 0), kind: "LabeledStatement", label: name(2, 1, "outer", 1), tsonic: { target: target(1) },
    statement: { ...header(3, 1), kind: "Block", statements: nodeList([inner]), multiLine: false, tsonic: null } };
  body.root.statements = nodeList([readyStatement(outer)]);
  body.root.endOfFileToken = { ...header(9, 0), kind: "EndOfFile", tsonic: null };
  const { source, module } = emptyVerificationInput(body);
  source.tree.statements = { ...body.root.statements, nodes: structuredClone(body.root.statements.nodes.map(slot => slot.node)) };
  source.tree.endOfFileToken = { ...body.root.endOfFileToken };
  const checkedOuter = source.tree.statements.nodes[0];
  const checkedInner = checkedOuter.statement.statements.nodes[0];
  const checkedStop = checkedInner.statement.statements.nodes[0];
  for (const node of [checkedOuter, checkedInner, checkedStop]) {
    node.label.tsonic = { core: emptyCore(), ...node.label.tsonic };
    node.tsonic = null;
  }
  const verify = () => {
    const findings = [];
    verifySourcePreservation(body, source, module, { original: source.bodies[0], nestedRoots: new Set(), headers: [] },
      (rule, node) => findings.push([rule, node?.id]));
    return findings;
  };
  assert.deepEqual(verify(), []);
  const expected = stop.tsonic.target;
  for (const crossed of [target(inner.id), { ...expected, body: "crossed" }]) {
    stop.tsonic.target = crossed;
    stop.label.tsonic.target = crossed;
    assert.deepEqual(verify(), [["node-reference", stop.id]]);
  }
  stop.tsonic.target = expected;
  stop.label.tsonic.target = expected;
  checkedStop.label.tsonic.target = null;
  assert.deepEqual(verify(), [["node-reference", stop.id]]);
  checkedStop.label.tsonic.target = expected;
  assert.deepEqual(verify(), []);
});

for (const includeHole of [false, true]) {
  test(`the actual generic tuple-pattern parameter preserves its real whole-argument and named local slots: hole=${includeHole}`, () => {
    const fixture = bindingPatternScenario(includeHole);
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  });
}

test("a named element cannot discard its real binding phase in favour of the hole arm", () => {
  const fixture = bindingPatternScenario(false);
  const actual = fixture.binding.tsonic;
  fixture.binding.tsonic = { role: "hole" };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("binding-element-role-exact", 7,
    "binding element role is hole exactly when its authored name is absent")]);
  fixture.binding.tsonic = actual;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("a hole cannot claim the adjacent genuine named element's binding record", () => {
  const fixture = bindingPatternScenario(true);
  fixture.hole.tsonic = fixture.binding.tsonic;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("binding-element-role-exact", 7,
    "binding element role is hole exactly when its authored name is absent")]);
  fixture.hole.tsonic = { role: "hole" };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("a bodyless type-only module verifies its real tree without constructing a body", () => {
  const fixture = typeAliasModuleScenario();
  assertCompleteValue(verifyChapter(fixture.input, fixture.module), []);
  assertCompleteValue(fixture.queries, [{ kind: "module", module: moduleId }]);
});

for (const changed of ["publication-module", "source-module", "publication-tree"]) {
  test(`module identity independently rejects a different actual ${changed}`, async () => {
    const { encodeModuleId, encodePackageId } = await import("../../packages/host/dist/ids/index.js");
    const fixture = typeAliasModuleScenario();
    const otherModule = encodeModuleId({ package: encodePackageId("other"), path: "other" });
    const input = { ...fixture.input,
      module: changed === "publication-module" ? { ...fixture.module, module: otherModule }
        : changed === "publication-tree" ? { ...fixture.module, tree: structuredClone(fixture.module.tree) } : fixture.module,
      source: changed === "source-module" ? { ...fixture.input.source, module: otherModule } : fixture.input.source };
    assertCompleteValue(verifyChapter(input, fixture.module), [nodeViolation("module-node-identity", 0,
      "module tree does not retain its actual source and publication identity")]);
    assert.equal(fixture.module.module, moduleId);
    assert.equal(fixture.input.module === fixture.module, true);
    assertCompleteValue(verifyChapter(fixture.input, fixture.module), []);
  });
}

test("ready module scalar parent references resolve in the actual source arena", () => {
  const fixture = typeAliasModuleScenario(true);
  fixture.body.root.parent = 99;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    nodeViolation("parent-reference", 0, "typed node parent differs from the real authored parent"),
    nodeViolation("node-reference", 0, "node identity does not name an actual node in its module arena"),
  ]);
  fixture.body.root.parent = null;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});


test("module repeated missing declarations share the actual nullable cache and singleton diagnostic", async () => {
  const { encodeDefId } = await import("../../packages/host/dist/ids/index.js");
  const fixture = typeAliasModuleScenario(true);
  const missing = encodeDefId({ module: moduleId, segments: [{ name: "missing", ordinal: 0 }] });
  const actual = fixture.input.declarationOf;
  const queries = [];
  fixture.input.declarationOf = definition => { queries.push(definition); return actual(definition); };
  fixture.keyword.tsonic.declarations = [missing, missing];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("cross-owner-qualified", 3,
    "definition reference does not name an actual declaration")]);
  assertCompleteValue(queries, [ownerId, fixture.definition, missing]);
  queries.length = 0;
  fixture.keyword.tsonic.declarations = [fixture.definition, fixture.definition];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  assertCompleteValue(queries, [ownerId, fixture.definition]);
  queries.length = 0;
  fixture.keyword.tsonic.declarations = [];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  assertCompleteValue(queries, [ownerId, fixture.definition]);
});

test("the ready module's body verifier owns its invalid type payload", () => {
  const fixture = typeAliasModuleScenario(true);
  fixture.alias.tsonic.type = 9;
  assertCompleteValue(verifyChapter(fixture.input, fixture.module), []);
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("type-closed", 1,
    "typed reference does not reach a present closed type/signature graph")]);
  fixture.alias.tsonic.type = 0;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("module definition payloads resolve through the actual declaration reader", () => {
  const fixture = typeAliasModuleScenario(true);
  fixture.keyword.tsonic.declarations = ["D[M[P[foreign];types];missing]"];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("cross-owner-qualified", 3,
    "definition reference does not name an actual declaration")]);
  fixture.keyword.tsonic.declarations = [fixture.definition];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("a module retains the actual qualified signature-owner finding and its complete corrected opposite", () => {
  const fixture = typeAliasModuleScenario();
  const signature = { id: 1, declaration: fixture.definition, owner: { kind: "item", value: { owner: fixture.definition, node: 99 } },
    composition: null, kind: "call", typeParameters: [], receiver: null, parameters: [], result: 0 };
  fixture.input.types.signatures.push(signature);
  assertCompleteValue(verifyChapter(fixture.input, fixture.module), [nodeViolation("cross-owner-qualified", 0,
    "type verifier: cross-owner-qualified")]);
  signature.owner.value.node = 1;
  assertCompleteValue(verifyChapter(fixture.input, fixture.module), []);
});

test("module verification stops before a genuine published body and leaves its reference failure to that body exactly once", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  body.completion = 9;
  const actualBodyScopes = input.bindingScopesOf;
  const queries = [];
  input.bindingScopesOf = (target, subject, visit) => {
    queries.push(structuredClone(target));
    return target.kind === "module" ? completeScopes(target.module === moduleId ? [] : null)
      : actualBodyScopes(target, subject, visit);
  };
  assertCompleteValue(verifyChapter(input, input.module), []);
  assertCompleteValue(verifyBody(input, body), [bodyViolation("type-closed",
    "typed reference does not reach a present closed type/signature graph")]);
  assertCompleteValue(queries, [{ kind: "module", module: moduleId },
    { kind: "body", instance: { body: bodyId, bindings: { kind: "parametric" } } }]);
});

test("unknown module binding context is not treated as the known empty occurrence vector", () => {
  const fixture = typeAliasModuleScenario();
  fixture.input.bindingScopesOf = () => completeScopes(null);
  assertCompleteValue(verifyChapter(fixture.input, fixture.module), [nodeViolation("binding-vector-complete", 0,
    "binding target has no actual supplied scope inventory")]);
  fixture.input.bindingScopesOf = target => completeScopes(target.kind === "module" && target.module === moduleId ? [] : null);
  assertCompleteValue(verifyChapter(fixture.input, fixture.module), []);
});

test("an extra module scope remains a complete node-site finding, not a guessed body scope", () => {
  const fixture = typeAliasModuleScenario();
  fixture.scopes.push(emptyScope());
  assertCompleteValue(verifyChapter(fixture.input, fixture.module), [nodeViolation("binding-vector-complete", 0,
    "supplied binding scope has no corresponding actual vector")]);
  fixture.scopes.pop();
  assertCompleteValue(verifyChapter(fixture.input, fixture.module), []);
});

test("a genuine sparse published-body vector is an exact module-path caller defect", () => {
  const fixture = typeAliasModuleScenario();
  fixture.module.bodies = Array(1);
  assert.throws(() => verifyChapter(fixture.input, fixture.module), { name: "TypeError",
    message: 'ir-tir: sparse vector at $module["bodies"][0]' });
});

test("a null body-scope answer preserves the complete real instance and reports unresolved context once", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  const queries = [];
  input.bindingScopesOf = target => { queries.push(structuredClone(target)); return completeScopes(null); };
  assertCompleteValue(verifyBody(input, body), [bodyViolation("binding-vector-complete",
    "binding target has no actual supplied scope inventory")]);
  assertCompleteValue(queries, [{ kind: "body", instance: { body: bodyId, bindings: { kind: "parametric" } } }]);
});

for (const selected of [0, 1]) {
  test(`scope lookup distinguishes the complete bound environment for instance ${selected}`, () => {
    const fixture = genericFunctionScenario();
    const body = fixture.instances[selected];
    const input = fixture.inputFor(body);
    const reader = input.bindingScopesOf;
    const queries = [];
    input.bindingScopesOf = (target, subject, visit) => { queries.push(structuredClone(target)); return reader(target, subject, visit); };
    assertCompleteValue(verifyBody(input, body), []);
    const expectedBindings = { kind: "instantiated", bindings: { classBindings: [],
      methodBindings: [{ kind: "bound", parameter: fixture.typeDefinition, type: selected + 2 }],
      capturedBindings: [], selfBindings: [] } };
    assertCompleteValue(queries, [{ kind: "body", instance: { body: fixture.functionBody, bindings: expectedBindings } }]);
    assert.equal(reader({ kind: "body", instance: { body: fixture.functionBody,
      bindings: fixture.instances[1 - selected].bindings } }, body, null).scopes, null);
  });
}

test("missing and extra actual vector scopes are not guessed from empty data or object sharing", () => {
  const body = emptyModuleBody();
  const missing = emptyVerificationInput(body);
  replaceScopeInventory(missing, [emptyScope()]);
  assertCompleteValue(verifyBody(missing, body), [
    { rule: "binding-vector-complete", site: { kind: "node", module: moduleId, node: 0 },
      detail: [{ kind: "text", value: "actual binding vector has no corresponding supplied scope" }] },
  ]);
  const extra = emptyVerificationInput(body);
  bodyScopes(extra, body).push(emptyScope());
  assertCompleteValue(verifyBody(extra, body), [bodyViolation("binding-vector-complete", "supplied binding scope has no corresponding actual vector")]);
  body.root.tsonic.template.lexicalBindings = body.lexicalBindings;
  assertCompleteValue(verifyBody(emptyVerificationInput(body), body), [], "two declared visits remain two actual scope positions");
});

test("actual table-only lower findings retain their complete type/signature order without occurrence fallbacks", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  input.types.terms.push({ kind: "array", element: 99, readonly: false });
  input.types.signatures.push({ id: 8, declaration: null,
    owner: { kind: "item", value: { owner: "D[M[P[p];m];foreign]", node: 0 } },
    composition: null, kind: "call", typeParameters: [], receiver: null, parameters: [], result: 99 });
  assertCompleteValue(verifyBody(input, body), [
    bodyViolation("type-closed", "type verifier: type-reference"),
    bodyViolation("type-closed", "type verifier: signature-order"),
    bodyViolation("cross-owner-qualified", "type verifier: cross-owner-qualified"),
    bodyViolation("type-closed", "type verifier: type-reference"),
  ]);
});

test("the indexed lower join preserves every original finding across repeated binding and evidence occurrences", () => {
  const body = emptyModuleBody();
  const repeated = { ...emptyBindings(), selfBindings: [
    { kind: "rigid", owner: ownerId }, { kind: "rigid", owner: ownerId },
  ] };
  body.lexicalBindings = repeated;
  body.root.tsonic.template.lexicalBindings = repeated;
  const component = { kind: "body", value: { body: bodyId, node: 0 } };
  const evidence = { ...typeEvidence({ kind: "dynamic" }), nominal: ownerId,
    sum: { kind: "authored", component, bindings: emptyBindings(), arms: [
      { authoredIndex: 1, component, member: 0 }, { authoredIndex: 0, component, member: 0 },
    ] } };
  body.evidence = [evidence, evidence];
  const input = emptyVerificationInput(body, [], 4);
  input.types.terms.push({ kind: "array", element: 99, readonly: false });
  assertCompleteValue(verifyBody(input, body), [
    bodyViolation("type-closed", "type verifier: type-reference"),
    bodyViolation("binding-vector-complete", "type verifier: binding-vector-complete"),
    bodyViolation("binding-vector-complete", "type verifier: self-owner"),
    bodyViolation("binding-vector-complete", "type verifier: self-owner"),
    nodeViolation("binding-vector-complete", 0, "type verifier: binding-vector-complete"),
    nodeViolation("binding-vector-complete", 0, "type verifier: self-owner"),
    nodeViolation("binding-vector-complete", 0, "type verifier: self-owner"),
    bodyViolation("evidence-reference", "type verifier: evidence-type"),
    bodyViolation("evidence-reference", "type verifier: sum-arm-order"),
    bodyViolation("evidence-reference", "type verifier: sum-arm-order"),
    bodyViolation("evidence-reference", "type verifier: evidence-type"),
    bodyViolation("evidence-reference", "type verifier: sum-arm-order"),
    bodyViolation("evidence-reference", "type verifier: sum-arm-order"),
  ]);
});

test("a deferred closure decision is a saved invocation of its own occurrence, verified with its context and evidence", () => {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  const context = { occurrence: { body: body.body, node: 2 }, origin: origin(), bindings: body.root.tsonic.callable.template.lexicalBindings };
  const evidence = { type: 4, component: { kind: "body", value: context.occurrence },
    category: { kind: "known", category: "callable" }, numeric: null, sum: null, nominal: null, pointer: null };
  const decided = body.root.tsonic.closure;
  body.root.tsonic.closure = { kind: "deferred", deferred: { result: 4, invocation: { rule: "closure", input: { context, callable: evidence, captures: [] } } } };
  const input = fixture.inputFor(body);
  replaceScopeInventory(input, [fixture.scope, fixture.scope, fixture.scope]);
  assertCompleteValue(verifyBody(input, body), []);
  context.occurrence = { body: body.body, node: 3 };
  assertCompleteValue(verifyBody(input, body), [nodeViolation("deferred-parameters", 2,
    "saved invocation does not retain its occurrence and complete captured rigid-parameter support")]);
  context.occurrence = { body: body.body, node: 2 };
  body.root.tsonic.closure = decided;
  replaceScopeInventory(input, [fixture.scope, fixture.scope]);
  assertCompleteValue(verifyBody(input, body), []);
});

test("a closure's rows follow the storage of each captured binding, and the created body states the closure's outcome", () => {
  // function make(p: int32, in r: int32, <moved> m: Box) { let x = 0; let n = 0; const c = 5; const o = { count: 0 };
  //   return () => { x += 1; o.count += 1; return x + n + c + p + r + m.size + o.count; }; }
  // [name, HIR role, mutable, passing of the parameter or null, a captured location is required]
  const rows = [
    ["x, a let the closure reassigns", "binding", true, null, true],
    ["n, a let never reassigned", "binding", true, null, true],
    ["c, a const holding a primitive", "binding", false, null, false],
    ["o, a const holding an object reference whose contents are written", "binding", false, null, false],
    ["p, a by-value parameter", "parameter", true, "by-value", true],
    ["r, a byref-readwrite parameter that cannot be reassigned", "parameter", false, "byref-readwrite", true],
    ["m, a moved parameter that cannot be reassigned", "parameter", false, "move", false],
  ];
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  const outerLocals = rows.map(([name, role, mutable], id) => ({ id, declaration: { kind: "body", value: { body: bodyId, node: 0 } },
    name: name.slice(0, 1), role, checkerSlot: available(0), capturedFrom: null, mutable }));
  const outerParams = rows.flatMap(([, role, , passing], local) => role === "parameter"
    ? [{ local, declaration: ownerId, role: "required", passing, initializer: null }] : []);
  const captures = rows.map((_row, local) => ({ body: bodyId, local }));
  const logical = rows.map(([, , , , location]) => location ? "captured-location" : "captured-value");
  const decided = modes => ({ kind: "decided", decision: { carrier: 4, captures: captures.map((local, index) => ({ local, capture: modes[index] })), execution: { kind: "pure" } } });
  const stated = modes => captures.map((local, index) => ({ local, capture: modes[index] }));
  fixture.originalFunction.captures = captures;
  fixture.checkedFunction.tsonic.captures = captures;
  for (const published of [fixture.functionTemplate, ...fixture.instances]) {
    published.captures = stated(logical);
    published.root.tsonic.closure = decided(logical);
  }
  const input = fixture.inputFor(body);
  const outer = input.source.bodies.find(candidate => candidate.body === bodyId);
  outer.locals = outerLocals; outer.params = outerParams;
  const localExists = input.localExists;
  input.localExists = reference => reference.body === bodyId ? outerLocals[reference.local] !== undefined : localExists(reference);
  assertCompleteValue(verifyBody(input, body), []);
  // Storage another party can still write is a captured location: a binding that can be reassigned, a parameter passed by
  // reference. For the others the evidence forces neither value. A captured value of o is the reference o holds: the
  // object's contents stay shared through it.
  const binding = nodeViolation("closure-capture-binding", 2, "a binding whose storage another party can write is a captured location");
  for (const [position, [name, , , , location]] of rows.entries()) {
    const flipped = logical.map((capture, index) => index !== position ? capture
      : capture === "captured-location" ? "captured-value" : "captured-location");
    body.root.tsonic.closure = decided(flipped); body.captures = stated(flipped);
    assertCompleteValue(verifyBody(input, body), location ? [binding] : [], name);
  }
  body.root.tsonic.closure = decided(logical.map(() => "captured-location")); body.captures = stated(logical.map(() => "captured-location"));
  assertCompleteValue(verifyBody(input, body), []);
  // The created body states the decided rows: locals, order and logical capture.
  const agree = bodyViolation("capture-rows-agree", "body capture rows do not state the outcome of the closure that creates the body", fixture.functionBody);
  body.root.tsonic.closure = decided(logical); body.captures = stated(logical);
  const order = bodyViolation("stable-order", "capture and nested-body inventories do not retain actual source order", fixture.functionBody);
  for (const [label, changed, expected] of [
    ["a different logical capture", stated(logical.map((capture, index) => index !== 2 ? capture : "captured-location")), [agree]],
    ["the rows in another order", [stated(logical)[1], stated(logical)[0], ...stated(logical).slice(2)], [order, agree]],
    ["a row short", stated(logical).slice(1), [order, agree]],
    ["a row more", [...stated(logical), stated(logical)[0]], [order, agree]],
    ["a null row in a ready body", stated(logical.map((capture, index) => index === 0 ? null : capture)), [agree]],
  ]) {
    body.captures = changed;
    assertCompleteValue(verifyBody(input, body), expected, label);
  }
  body.captures = stated(logical);
  // A deferred closure rule: the parametric template states the saved locals with no capture yet, every row null; each
  // instance decides, and its created body states the decided rows.
  const context = { occurrence: { body: body.body, node: 2 }, origin: origin(), bindings: body.root.tsonic.callable.template.lexicalBindings };
  const evidence = (type, category) => ({ type, component: { kind: "body", value: context.occurrence },
    category: { kind: "known", category }, numeric: null, sum: null, nominal: null, pointer: null });
  const incoming = rows.map(([, role, , passing]) => role === "parameter" ? { kind: "parameter", passing } : { kind: "binding" });
  const saved = captures.map((local, position) => ({ local, value: evidence(3, "number"), reassignable: rows[position][2], incoming: incoming[position] }));
  const deferred = captured => ({ kind: "deferred", deferred: { result: 4, invocation: { rule: "closure", input: {
    context, callable: evidence(4, "callable"), captures: captured } } } });
  body.root.tsonic.closure = deferred(saved); body.captures = stated(rows.map(() => null));
  replaceScopeInventory(input, [fixture.scope, fixture.scope, fixture.scope]);
  assertCompleteValue(verifyBody(input, body), [], "a non-empty deferred template");
  for (const instance of fixture.instances) {
    assertCompleteValue(instance.root.tsonic.closure, decided(logical));
    assertCompleteValue(instance.captures, stated(logical));
    assertCompleteValue(verifyBody(fixture.inputFor(instance), instance).filter(violation => violation.rule === "capture-rows-agree"), [],
      "its instance states the decided rows");
  }
  body.captures = stated(rows.map((_row, index) => index === 0 ? logical[0] : null));
  assertCompleteValue(verifyBody(input, body), [agree], "mixed null and decided rows under a deferred closure");
  body.captures = stated(logical);
  assertCompleteValue(verifyBody(input, body), [agree], "decided rows under a deferred closure");
  body.captures = stated(rows.map(() => null));
  const savedBinding = nodeViolation("closure-capture-binding", 2, "saved capture evidence does not state the binding evidence of its captured locals");
  for (const [label, changed] of [
    ["the reassignment fact", saved.map((capture, index) => index === 3 ? { ...capture, reassignable: true } : capture)],
    ["the reassignment fact, the other way", saved.map((capture, index) => index === 0 ? { ...capture, reassignable: false } : capture)],
    ["the kind of the incoming storage", saved.map((capture, index) => index === 3 ? { ...capture, incoming: { kind: "parameter", passing: "by-value" } } : capture)],
    ["the passing mode", saved.map((capture, index) => index === 5 ? { ...capture, incoming: { kind: "parameter", passing: "move" } } : capture)],
    ["a parameter saved as a binding", saved.map((capture, index) => index === 4 ? { ...capture, incoming: { kind: "binding" } } : capture)],
  ]) {
    body.root.tsonic.closure = deferred(changed);
    assertCompleteValue(verifyBody(input, body), [savedBinding], label);
  }
  const sequence = nodeViolation("capture-qualified", 2, "closure captures do not retain the real authored outer-local sequence");
  body.root.tsonic.closure = deferred([saved[1], saved[0], ...saved.slice(2)]);
  body.captures = [stated(rows.map(() => null))[1], stated(rows.map(() => null))[0], ...stated(rows.map(() => null)).slice(2)];
  assertCompleteValue(verifyBody(input, body), [order, sequence], "the saved locals in another order");
  body.root.tsonic.closure = deferred(saved); body.captures = stated(rows.map(() => null));
  // A captured local with no row in its checked body, and a source body list with a hole: no evidence, so no finding from
  // the binding rule. The decided closure has no saved context, so the template's scope inventory is its own again.
  replaceScopeInventory(input, [fixture.scope, fixture.scope]);
  const rowless = { body: bodyId, local: rows.length };
  const withRowless = [...captures, rowless];
  fixture.originalFunction.captures = withRowless;
  fixture.checkedFunction.tsonic.captures = withRowless;
  input.localExists = reference => reference.body === bodyId ? reference.local <= rows.length : localExists(reference);
  body.root.tsonic.closure = { kind: "decided", decision: { carrier: 4, captures: [...stated(logical), { local: rowless, capture: "captured-value" }], execution: { kind: "pure" } } };
  body.captures = [...stated(logical), { local: rowless, capture: "captured-value" }];
  assertCompleteValue(verifyBody(input, body), [], "a captured local without a row");
  input.source.bodies.length += 1;
  assertCompleteValue(verifyBody(input, body), [], "a hole in the source body list");
  input.source.bodies.length -= 1;
  // A closure that saved another rule names no captured locals.
  body.root.tsonic.closure = { kind: "deferred", deferred: { result: 4, invocation: { rule: "refinement", input: {
    context, source: evidence(3, "number"), checked: evidence(3, "number") } } } };
  assertCompleteValue(verifyBody(input, body).filter(violation => violation.rule === "closure-capture-total"),
    [nodeViolation("closure-capture-total", 2, "a deferred closure does not save the closure rule's evidence of its captured locals")]);
});

test("a shared vector is authenticated against each occurrence's actual declaration, never an object-wide owner union", () => {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  const context = { occurrence: { body: body.body, node: 2 }, origin: origin(), bindings: body.root.tsonic.callable.template.lexicalBindings };
  const evidence = { type: 4, component: { kind: "body", value: context.occurrence },
    category: { kind: "known", category: "callable" }, numeric: null, sum: null, nominal: null, pointer: null };
  const endpoint = { declaration: ownerId, role: "advertised", signature: 0, body: bodyId };
  const candidate = { ordinal: 0, declaration: ownerId, advertised: endpoint, advertisedSignature: 0,
    api: { ...endpoint, role: "api-body" }, apiSignature: 0,
    bindings: body.lexicalBindings, conditionalFailure: null };
  body.root.tsonic.conversion = { kind: "deferred", deferred: { result: 4, invocation: { rule: "candidate", input: {
    context, kind: "call", callee: evidence, receiver: null, typeArguments: [], arguments: [], candidates: [candidate] } } } };
  const input = fixture.inputFor(body);
  replaceScopeInventory(input, [fixture.scope, fixture.scope, emptyScope(), fixture.scope]);
  assert.equal(candidate.bindings === body.lexicalBindings, true);
  assertCompleteValue(verifyBody(input, body), [nodeViolation("binding-vector-complete", 2,
    "type verifier: binding-vector-complete")]);
  candidate.bindings = emptyBindings();
  assertCompleteValue(verifyBody(input, body), []);
  candidate.bindings = body.lexicalBindings;
  candidate.declaration = fixture.definition;
  candidate.advertised = { declaration: fixture.definition, role: "advertised", signature: 1, body: body.body };
  candidate.advertisedSignature = 1;
  candidate.api = { ...candidate.advertised, role: "api-body" };
  candidate.apiSignature = 1;
  bodyScopes(input, body)[2] = fixture.scope;
  assertCompleteValue(verifyBody(input, body), []);
});

for (const resolution of ["local", "definition", "known-aliases", "missing-definition", "missing-alias", "repeated-missing-aliases"]) {
  test(`body definition closure preserves the complete ${resolution} vector at Identifier9`, async () => {
    const { encodeDefId } = await import("../../packages/host/dist/ids/index.js");
    const fixture = genericFunctionScenario();
    const body = fixture.functionTemplate;
    const input = fixture.inputFor(body);
    const value = body.root.body.statements.nodes[0].expression;
    const original = value.tsonic.resolution;
    const missing = encodeDefId({ module: moduleId, segments: [{ name: "missing", ordinal: 0 }] });
    if (resolution !== "local") value.tsonic.resolution = { kind: "definition",
      definition: resolution === "missing-definition" ? missing : fixture.valueDefinition,
      aliases: resolution === "known-aliases" ? [{ kind: "body", value: { body: body.body, node: value.id } },
        { kind: "item", value: { owner: fixture.definition, node: value.id } }]
        : resolution === "missing-alias" ? [{ kind: "item", value: { owner: missing, node: value.id } }]
          : resolution === "repeated-missing-aliases" ? [0, 1].map(() => ({ kind: "item", value: { owner: missing, node: value.id } })) : [] };
    const expected = resolution === "missing-definition"
      ? [nodeViolation("cross-owner-qualified", 9, "definition reference does not name an actual declaration")]
      : resolution === "missing-alias" || resolution === "repeated-missing-aliases" ? [
        nodeViolation("cross-owner-qualified", 9, "source reference does not name an actual node in its declared owner"),
        nodeViolation("cross-owner-qualified", 9, "definition reference does not name an actual declaration"),
      ] : [];
    assertCompleteValue(verifyBody(input, body), expected);
    value.tsonic.resolution = original;
    assertCompleteValue(verifyBody(input, body), []);
  });
}

test("binding occurrence roles preserve exact qualification and genuine namespace identities", async () => {
  const { verifyOccurrenceRole } = await import("../../packages/host/dist/ir-tir/verify-occurrences.js");
  const occurrence = { kind: "item", value: { owner: ownerId, node: 4 } };
  const target = { ...header(4), kind: "Identifier", text: "binding", tsonic: { role: "binding-name", binding: occurrence } };
  const source = { ...target, tsonic: { core: emptyCore(), ...target.tsonic } };
  const check = (actual, checked) => {
    const findings = [];
    verifyOccurrenceRole(actual, checked, (rule, node, detail) => findings.push({ rule, node: node.id, detail }));
    return findings;
  };
  assert.deepStrictEqual(check(target, source), []);
  for (const checked of [undefined, { ...source, tsonic: null }]) assert.deepStrictEqual(check(target, checked), []);
  for (const [actual, checked] of [
    [{ ...target, tsonic: { role: "binding-name" } }, source],
    [target, { ...source, tsonic: { core: emptyCore(), role: "binding-name" } }],
    [{ ...target, tsonic: { ...target.tsonic, binding: { kind: "body", value: { body: bodyId, node: 4 } } } }, source],
  ]) assert.deepStrictEqual(check(actual, checked), [{ rule: "binding-capture-owner", node: 4,
    detail: "typed binding syntax must retain its actual checked qualified occurrence" }]);
  const namespace = { ...target, kind: "NamespaceExport", name: target,
    tsonic: { definition: ownerId, binding: occurrence } };
  const checkedNamespace = { ...namespace, tsonic: { ...namespace.tsonic, core: emptyCore() } };
  assert.deepStrictEqual(check(namespace, checkedNamespace), []);
  assert.deepStrictEqual(check(namespace, { ...checkedNamespace, tsonic: { ...checkedNamespace.tsonic, definition: "other" } }), [
    { rule: "binding-capture-owner", node: 4, detail: "a namespace export must retain its genuine same-node F1 declaration" },
  ]);
  const clause = { ...header(4), kind: "ImportClause", phaseModifier: null, name: null, namedBindings: null, tsonic: null };
  const checkedClause = { ...clause, tsonic: { core: emptyCore(), target: { kind: "available", value: { target: "project", module: moduleId } }, bindings: [occurrence] } };
  assert.deepStrictEqual(check(clause, checkedClause), []);
  assert.equal(check({ ...clause, tsonic: { binding: occurrence } }, checkedClause)[0].rule, "binding-capture-owner");
  assert.deepStrictEqual(check({ ...clause, name: target, tsonic: { binding: occurrence } }, checkedClause), []);
  for (const kind of ["ImportSpecifier", "NamespaceImport"]) {
    const imported = { ...target, kind, name: target, tsonic: { binding: occurrence } };
    const original = { ...imported, tsonic: { core: emptyCore(), target: checkedClause.tsonic.target, bindings: [occurrence] } };
    assert.deepStrictEqual(check(imported, original), []);
    for (const phase of [null, {}]) assert.equal(check({ ...imported, tsonic: phase }, original)[0].rule, "binding-capture-owner");
    for (const checked of [undefined, { ...original, kind: "ImportClause" },
      { ...original, tsonic: { ...original.tsonic, bindings: [] } },
      { ...original, tsonic: { ...original.tsonic, bindings: [{ kind: "body", value: { body: bodyId, node: 4 } }] } }])
      assert.equal(check(imported, checked)[0].rule, "binding-capture-owner");
    assert.equal(check({ ...imported, tsonic: { binding: { ...occurrence, value: { ...occurrence.value, node: 5 } } } }, original)[0].rule,
      "binding-capture-owner");
  }
  for (const [actual, checked] of [[{ ...clause, name: target }, checkedClause],
    [{ ...clause, name: target, tsonic: { binding: occurrence } }, { ...checkedClause, tsonic: { ...checkedClause.tsonic, bindings: [] } }],
    [{ ...clause, name: target, tsonic: { binding: { ...occurrence, value: { ...occurrence.value, node: 5 } } } }, checkedClause]])
    assert.equal(check(actual, checked)[0].rule, "binding-capture-owner");
});

test("body scalar definitions share the real nullable declaration cache only within one invocation", async () => {
  const { encodeDefId } = await import("../../packages/host/dist/ids/index.js");
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  const input = fixture.inputFor(body);
  const value = body.root.body.statements.nodes[0].expression;
  const missing = encodeDefId({ module: moduleId, segments: [{ name: "missing", ordinal: 0 }] });
  value.tsonic.resolution = { kind: "definition", definition: missing, aliases: [] };
  const actual = input.declarationOf;
  const queries = [];
  input.declarationOf = definition => { queries.push(definition); return actual(definition); };
  assertCompleteValue(verifyBody(input, body), [nodeViolation("cross-owner-qualified", 9,
    "definition reference does not name an actual declaration")]);
  assertCompleteValue(queries, [fixture.definition, fixture.typeDefinition, fixture.valueDefinition, missing]);
  queries.length = 0;
  fixture.declarations.set(missing, { scope: emptyScope(), parameterCount: 0, endpoints: [] });
  assertCompleteValue(verifyBody(input, body), []);
  assertCompleteValue(queries, [fixture.definition, fixture.typeDefinition, fixture.valueDefinition, missing]);
});

for (const variant of ["outer", "template", "string", "int32"]) {
  test(`authentic generic function ${variant} preserves its own template, formal storage and complete publication`, () => {
    const fixture = genericFunctionScenario();
    const selected = variant === "outer" ? fixture.outer : variant === "template" ? fixture.functionTemplate
      : fixture.instances[variant === "string" ? 0 : 1];
    assertCompleteValue(verifyBody(fixture.inputFor(selected), selected), []);
    assert.equal(fixture.outer.dependence, "parametric");
    assert.equal(fixture.functionTemplate.dependence, "binding-dependent");
    assert.equal(fixture.functionTemplate.root === fixture.module.tree.root.statements.nodes[0].node.expression, true);
    assert.equal(fixture.instances[0].root === fixture.instances[1].root, false);
    assert.equal(fixture.instances[0].root.id, fixture.instances[1].root.id);
    assert.equal(fixture.instances[0].root.body.statements.nodes[0].expression.tsonic.type, 2);
    assert.equal(fixture.instances[1].root.body.statements.nodes[0].expression.tsonic.type, 3);
  });
}

for (const selected of ["outer", "template", "string", "int32"]) {
  test(`several genuine ${selected} formals retain complete source, local and instance associations`, () => {
    const fixture = twoParameterScenario();
    const body = selected === "outer" ? fixture.outer : selected === "template" ? fixture.functionTemplate
      : fixture.instances[selected === "string" ? 0 : 1];
    assertCompleteValue(verifyBody(fixture.inputFor(body), body), []);
  });
}
test("several finalized formals cannot be reordered while their actual parameter nodes retain declared order", () => {
  const fixture = twoParameterScenario();
  const body = fixture.functionTemplate;
  body.params = [...body.params].reverse();
  assertCompleteValue(verifyBody(fixture.inputFor(body), body), [
    ...[5, 7].flatMap(node => [
      nodeViolation("authored-node-ids-preserved", node, "typed node identity differs from the actual authored node at this position"),
      nodeViolation("authored-node-ids-preserved", node + 1, "typed node identity differs from the actual authored node at this position"),
      nodeViolation("kind-children-shape", node + 1, "typed syntax does not retain the authored kind, fields and child presence"),
      nodeViolation("parent-reference", node + 1, "typed node parent differs from the real authored parent"),
    ]),
    bodyViolation("parameter-order", "parameter records do not retain the actual declared formal order", fixture.functionBody),
  ]);
});
test("omitting a second real formal preserves both inventory and actual occurrence findings", () => {
  const fixture = twoParameterScenario();
  const body = fixture.functionTemplate;
  body.params = body.params.slice(0, 1);
  assertCompleteValue(verifyBody(fixture.inputFor(body), body), [
    bodyViolation("parameter-order", "parameter records do not retain the actual declared formal order", fixture.functionBody),
    nodeViolation("parameter-order", 7, "parameter occurrence does not retain its actual declared formal and local association"),
  ]);
});

for (const mode of ["sync", "async", "generator", "async-generator"]) {
  test(`completion-endpoint uses the actual ${mode} body channels, not the API wrapper result`, () => {
    const fixture = callScenario(mode);
    const publication = fixture.input.bodyOf;
    const queries = [];
    fixture.input.bodyOf = instance => { queries.push(instance); return publication(instance); };
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    assertCompleteValue(queries, [{ body: fixture.functionBody, bindings: { kind: "instantiated", bindings: {
      classBindings: [], methodBindings: [{ kind: "bound", parameter: fixture.typeDefinition, type: 2 }], capturedBindings: [], selfBindings: [],
    } } }]);
    assert.equal(fixture.decision.completion.completion, 2);
    assert.equal(fixture.types.signatures[2].result, mode === "sync" ? 2 : 5);
    assert.equal(publication(fixture.callee.activation) === fixture.target, true);
  });
  test(`the actual ${mode} canonical body independently retains complete typed syntax and channels`, async () => {
    const fixture = callScenario(mode);
    const input = fixture.inputFor(fixture.target);
    input.nominalOf = fixture.input.nominalOf;
    if (mode !== "sync") {
      const types = await import("../../packages/host/dist/ir-types/index.js");
      const interner = admitFixtureTable(types, input.types);
      input.types = types.viewTypes(interner);
      input.bindingProjection = { interner, limits: { maximumDepth: 64, maximumVisits: 4096, maximumUnionMembers: 64, maximumIntersectionMembers: 64 } };
    }
    assertCompleteValue(verifyBody(input, fixture.target), []);
  });
  for (const channel of ["signature", "completion", "yielded", "sent"]) {
    test(`completion-endpoint detects the genuine ${mode}/${channel} canonical-body mismatch`, () => {
      const fixture = callScenario(mode);
      fixture.decision.completion[channel] = channel === "signature" || channel === "completion" ? 3
        : channel === "yielded" ? 2 : 3;
      const expected = [nodeViolation("completion-endpoint", 2,
        "selected completion does not retain the actual activated body's signature and channels")];
      assertCompleteValue(verifyBody(fixture.input, fixture.body), expected);
    });
  }
  test(`missing ${mode} actual publication remains only instance resolution, not invented completion channels`, () => {
    const fixture = callScenario(mode);
    fixture.module.bodies.splice(fixture.module.bodies.indexOf(fixture.target), 1);
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("nested-instance-key", 2,
      "instance does not select a real canonical body with the complete artifact environment")]);
  });
}

for (const mode of ["generator", "async-generator"]) {
  test(`direct yield retains the independent ${mode} site, mode and bound channels`, async () => {
    const fixture = callScenario(mode);
    const input = fixture.inputFor(fixture.target);
    input.nominalOf = fixture.input.nominalOf;
    const types = await import("../../packages/host/dist/ir-types/index.js");
    const interner = admitFixtureTable(types, input.types);
    input.types = types.viewTypes(interner);
    input.bindingProjection = { interner, limits: { maximumDepth: 64, maximumVisits: 4096, maximumUnionMembers: 64, maximumIntersectionMembers: 64 } };
    const site = fixture.target.root.body.statements.nodes[0].expression;
    const decision = site.tsonic.protocol.decision;
    const checked = fixture.functionNodes.get(site.id).tsonic.protocol.value;
    const expected = [nodeViolation("protocol-total", site.id, "a direct yield must retain its actual operand and the channels of its executing generator")];
    for (const [record, field, crossed] of [[decision, "asynchronous", !decision.asynchronous],
      [checked, "subject", site.id], [decision, "sent", decision.completion], [checked, "yielded", checked.sent]]) {
      const original = record[field];
      record[field] = crossed;
      assertCompleteValue(verifyBody(input, fixture.target), expected);
      record[field] = original;
    }
    assertCompleteValue(verifyBody(input, fixture.target), []);
  });
}

for (const field of ["candidate", "advertised"]) {
  test(`actual callable ${field} association is authenticated against independent canonical records`, () => {
    const fixture = callScenario();
    if (field === "candidate") fixture.decision.candidate = 99;
    else fixture.decision.advertised = { ...fixture.decision.advertised, body: bodyId };
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("call-endpoints", 2,
      "selected callable endpoints do not belong to their actual declarations and candidate")]);
  });
}
const callEndpoints = () => [nodeViolation("call-endpoints", 2,
  "selected callable endpoints do not belong to their actual declarations and candidate")];
test("an overloaded family's implementation endpoint cannot stand in for its advertised endpoint", () => {
  const fixture = callScenario();
  fixture.decision.advertised = fixture.decision.api;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), callEndpoints());
});
test("a family without an advertised row selects one endpoint as both the advertised and the API endpoint", () => {
  const fixture = callScenario();
  const family = fixture.declarations.get(fixture.definition).endpoints;
  const advertised = fixture.decision.advertised;
  family.splice(family.indexOf(advertised), 1);
  fixture.decision.advertised = fixture.decision.api;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  fixture.decision.advertised = advertised;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), callEndpoints());
  fixture.decision.advertised = { ...fixture.decision.api, signature: 1 };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), callEndpoints());
});
test("an advertised row is a family member by its signature as well as its owner, role and body", () => {
  const fixture = callScenario();
  const family = fixture.declarations.get(fixture.definition).endpoints;
  family.push({ ...fixture.decision.advertised, signature: 3 });
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  family.pop();
  fixture.decision.advertised = { ...fixture.decision.advertised, signature: 3 };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), callEndpoints());
});
test("an API endpoint declared by another definition is selected only through the selected declaration's family", async () => {
  const fixture = await loadFrontFixture();
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    function pick(value: true): boolean;
    function pick(value: boolean): boolean;
    function pick(value: boolean): boolean { return value; }
    function other(value: true): boolean;
    function other(value: boolean): boolean;
    function other(value: boolean): boolean { return !value; }
    export function run(flag: boolean): boolean { return pick(flag); }
    export function runOther(flag: boolean): boolean { return other(flag); }
  `, ["run", "runOther"]);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const proof = typed.value.verifierOf(input.snapshot.entryPoint);
  const [, authoredHeader, authoredImplementation, , foreignHeader, foreignImplementation, run, runOther] =
    proof.source.tree.statements.nodes;
  const selectedBody = node => proof.module.bodies.find(row => row.body === node.tsonic.body && row.bindings.kind === "instantiated");
  const body = selectedBody(run);
  const foreignBody = selectedBody(runOther);
  assert.ok(body !== undefined && foreignBody !== undefined);
  const call = body.root.statements.nodes[0].expression;
  const application = call.tsonic.application.decision;
  const { callee } = application;
  const { advertised, api, completion } = callee.decision;
  const header = checked.value.callableFamilyOf(authoredHeader.tsonic.definition);
  const implementation = checked.value.callableFamilyOf(authoredImplementation.tsonic.definition);
  assert.equal(header?.kind, "header");
  assert.equal(header.ordinal, 1);
  assert.equal(implementation?.kind, "implementation");
  assert.equal(header.family === implementation.family && proof.source.callableFamilies.includes(header.family), true);
  assert.equal(proof.declarationOf(advertised.declaration).family === header, true);
  assert.equal(proof.declarationOf(api.declaration).family === implementation, true);
  assertCompleteValue(advertised, authoredHeader.tsonic.signatures[0]);
  assertCompleteValue(api, authoredImplementation.tsonic.signatures[0]);
  const target = proof.bodyOf(callee.activation);
  assert.equal(target === selectedBody(authoredImplementation) && target !== null, true);
  assert.equal(target.owner, api.declaration);
  assert.notEqual(advertised.signature, target.signature);
  assert.equal(proof.types.signatures[target.signature].declaration, api.declaration);
  assertCompleteValue(completion, { signature: target.signature, completion: target.completion, yielded: target.yielded, sent: target.sent });
  assertCompleteValue(verifyBody(proof, body), []);
  assertCompleteValue(verifyBody(proof, foreignBody), []);

  const site = { kind: "node", module: input.snapshot.entryPoint, node: call.id };
  const finding = (rule, value) => ({ rule, site, detail: [{ kind: "text", value }] });
  const endpoints = [finding("call-endpoints", "selected callable endpoints do not belong to their actual declarations and candidate")];
  const withFamily = (definition, family) => ({ ...proof, declarationOf: owner => {
    const actual = proof.declarationOf(owner);
    return owner === definition ? { ...actual, family } : actual;
  } });
  for (const family of [checked.value.callableFamilyOf(foreignImplementation.tsonic.definition),
    { ...implementation, family: { ...implementation.family } }]) {
    assertCompleteValue(verifyBody(withFamily(api.declaration, family), body), endpoints);
  }
  assertCompleteValue(verifyBody(withFamily(advertised.declaration, { ...header, ordinal: 0 }), body), endpoints);

  const foreign = foreignBody.root.statements.nodes[0].expression.tsonic.application.decision.callee;
  assert.equal(foreign.decision.advertised.declaration, foreignHeader.tsonic.definition);
  assert.equal(proof.bodyOf(foreign.activation) === selectedBody(foreignImplementation), true);
  try {
    application.callee = { activation: foreign.activation, decision: { ...callee.decision, api: foreign.decision.api,
      implementationBindings: foreign.decision.implementationBindings, completion: foreign.decision.completion } };
    assertCompleteValue(verifyBody(proof, body), endpoints);
    const wrongCompletion = [finding("completion-endpoint", "selected completion does not retain the actual activated body's signature and channels")];
    for (const mismatch of [{ signature: advertised.signature }, { sent: target.completion }]) {
      application.callee = { ...callee, decision: { ...callee.decision, completion: { ...completion, ...mismatch } } };
      assertCompleteValue(verifyBody(proof, body), wrongCompletion);
    }
  } finally {
    application.callee = callee;
  }
  assertCompleteValue(verifyBody({ ...proof, bodyOf: instance => {
    const actual = proof.bodyOf(instance);
    return actual === target ? null : actual;
  } }, body), [finding("nested-instance-key", "instance does not select a real canonical body with the complete artifact environment")]);
  assertCompleteValue(verifyBody(proof, body), []);
});
test("an enclosing capture's logical capture is read from the creating body's own typed row", () => {
  // function outer() { v is outer's capture of a local of f; return () => v; }: the closure (verified here, the root of its
  // body) captures v, a capture of the creating body; v's row in the creating body states whether it is a location.
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  // Two enclosing captures from the same creating body, so the creating artifact is found once and read twice.
  const foreign = { body: "B[D[M[P[foreign];source];f];function;0]", local: 0 };
  const foreignSecond = { ...foreign, local: 1 };
  const own = { body: bodyId, local: 0 };
  const ownSecond = { body: bodyId, local: 1 };
  const input = fixture.inputFor(body);
  const source = input.source.bodies.find(candidate => candidate.body === bodyId);
  source.locals = [{ id: 0, declaration: { kind: "body", value: { body: bodyId, node: 0 } }, name: "v", role: "capture",
    checkerSlot: available(0), capturedFrom: foreign, mutable: false },
  { id: 1, declaration: { kind: "body", value: { body: bodyId, node: 0 } }, name: "w", role: "capture",
    checkerSlot: available(0), capturedFrom: foreignSecond, mutable: false }];
  const localExists = input.localExists;
  input.localExists = reference => reference.body === foreign.body ? reference.local <= 1 : localExists(reference);
  fixture.originalFunction.captures = [ownSecond, own];
  fixture.checkedFunction.tsonic.captures = [ownSecond, own];
  const binding = nodeViolation("closure-capture-binding", 2, "a binding whose storage another party can write is a captured location");
  const judged = (enclosing, inner) => {
    fixture.outer.captures = enclosing === undefined ? [] : [{ local: foreignSecond, capture: "captured-value" }, { local: foreign, capture: enclosing }];
    body.captures = [{ local: ownSecond, capture: "captured-value" }, ...bodyRows([own], inner)];
    body.root.tsonic.closure = { kind: "decided", decision: { carrier: 4, captures: [{ local: ownSecond, capture: "captured-value" }, { local: own, capture: inner }],
      execution: { kind: "pure" } } };
    return verifyBody(input, body).filter(violation => violation.rule === "closure-capture-binding");
  };
  assertCompleteValue(judged("captured-location", "captured-value"), [binding], "an enclosing captured location is a captured location");
  assertCompleteValue(judged("captured-location", "captured-location"), []);
  assertCompleteValue(judged("captured-value", "captured-value"), [], "an enclosing captured value forces neither");
  assertCompleteValue(judged("captured-value", "captured-location"), []);
  assertCompleteValue(judged(null, "captured-value"), [], "a null row of the creating body states nothing yet");
  assertCompleteValue(judged(undefined, "captured-value"), [], "no row for the local it was captured from: no evidence");
  // An instance of the created body is created by an artifact of the creating body whose tree holds the instance's root as
  // a closure with the instance's lexical bindings. With no such artifact the context is missing and nothing is read: the
  // parametric creator is not substituted for it.
  const [first, second] = fixture.instances;
  for (const instance of [first, second]) {
    instance.captures = [{ local: ownSecond, capture: "captured-value" }, { local: own, capture: "captured-value" }];
    instance.root.tsonic.closure = { kind: "decided", decision: { carrier: 4,
      captures: [{ local: ownSecond, capture: "captured-value" }, { local: own, capture: "captured-value" }], execution: { kind: "pure" } } };
  }
  fixture.outer.captures = [{ local: foreignSecond, capture: "captured-value" }, { local: foreign, capture: "captured-location" }];
  const judgedInstance = instance => {
    const instanceInput = fixture.inputFor(instance);
    instanceInput.localExists = input.localExists;
    return verifyBody(instanceInput, instance).filter(violation => violation.rule === "closure-capture-binding");
  };
  assertCompleteValue(judgedInstance(first), [], "no artifact of the creating body creates this instance: missing context, no template guess");
  // Two artifacts of the same creating body, in different environments, each creating one instance, with different rows.
  const creatorFor = (instance, capture) => {
    const callable = instance.root.tsonic.callable;
    const closureNode = { ...instance.root, tsonic: { ...instance.root.tsonic, callable: { ...callable,
      template: { ...callable.template, lexicalBindings: instance.lexicalBindings } } } };
    return { ...fixture.outer, bindings: { kind: "instantiated", bindings: instance.lexicalBindings },
      captures: [{ local: foreignSecond, capture: "captured-value" }, { local: foreign, capture }],
      root: { ...fixture.outer.root, statements: nodeList([readyStatement({ ...fixture.outer.root.statements.nodes[0].node, expression: closureNode })]) } };
  };
  // Artifacts of the creating body that do not create the instance: no closure node for it, a closure with no template, a
  // template of another body. None of them is read.
  const withExpression = expression => ({ ...creatorFor(first, "captured-location"),
    root: { ...fixture.outer.root, statements: nodeList([readyStatement({ ...fixture.outer.root.statements.nodes[0].node, expression })]) } });
  const noClosure = { ...creatorFor(first, "captured-location"), root: { ...fixture.outer.root, statements: nodeList([]) } };
  const noTemplate = withExpression({ ...first.root, tsonic: { ...first.root.tsonic, callable: { ...first.root.tsonic.callable, template: null } } });
  const otherBody = withExpression({ ...first.root, tsonic: { ...first.root.tsonic, callable: { ...first.root.tsonic.callable,
    template: { ...first.root.tsonic.callable.template, body: bodyId, lexicalBindings: first.lexicalBindings } } } });
  const bodies = fixture.inputFor(first).module.bodies;
  const published = [...bodies];
  bodies.push(noClosure, noTemplate, otherBody);
  assertCompleteValue(judgedInstance(first), [], "artifacts that do not create the instance are not read");
  bodies.push(creatorFor(first, "captured-location"), creatorFor(second, "captured-value"));
  assertCompleteValue(judgedInstance(first), [binding], "the artifact that creates the first instance states a captured location");
  assertCompleteValue(judgedInstance(second), [], "the artifact that creates the second instance states a captured value");
  const firstInput = { ...fixture.inputFor(first), localExists: input.localExists };
  checkTirBodyAdmissionCuts(admitFixtureRead, product.verifyTir, firstInput, first);
  const decided = first.root.tsonic.closure;
  const occurrence = { body: first.body, node: first.root.id };
  first.root.tsonic.closure = { kind: "deferred", deferred: { result: 4, invocation: { rule: "closure",
    input: { context: { occurrence, origin: first.root.origin, bindings: first.lexicalBindings },
      callable: { type: 4, component: { kind: "body", value: occurrence }, category: { kind: "known", category: "callable" },
        numeric: null, sum: null, nominal: null, pointer: null },
      captures: decided.decision.captures.map(row => ({ local: row.local, reassignable: false, incoming: { kind: "capture", capture: row.capture },
        value: { type: 2, component: { kind: "body", value: occurrence }, category: { kind: "known", category: "string" },
          numeric: null, sum: null, nominal: null, pointer: null } })),
    } } } };
  checkTirBodyAdmissionCuts(admitFixtureRead, product.verifyTir, firstInput, first);
  first.root.tsonic.closure = decided;
  bodies.reverse();
  assertCompleteValue(judgedInstance(first), [binding], "publication order: the same artifact is read");
  assertCompleteValue(judgedInstance(second), [], "publication order: the same artifact is read for the second");
  bodies.push(creatorFor(first, "captured-value"));
  assertCompleteValue(judgedInstance(first), [], "two artifacts that both create the first instance: ambiguous, missing context");
  bodies.splice(0, bodies.length, ...published);
  // A capture-role local that names no captured-from local (refused by the HIR verifier) gives no evidence here.
  source.locals = [{ ...source.locals[0], capturedFrom: null }, source.locals[1]];
  assertCompleteValue(judged("captured-location", "captured-value"), [], "a capture without its captured-from local: no evidence");
});

test("a callee's activation names its API body", () => {
  const fixture = callScenario();
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  const original = fixture.callee.activation;
  fixture.callee.activation = { ...fixture.callee.activation, body: "B[D[M[P[p];m];other];function;0]" };
  assertCompleteValue(verifyBody(fixture.input, fixture.body).filter(violation => violation.rule === "call-endpoints"),
    [nodeViolation("call-endpoints", 2, "callee activation does not retain its actual API body")]);
  fixture.callee.activation = { ...original, bindings: fixture.instances[1].bindings };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    nodeViolation("call-endpoints", 2, "callee activation does not retain its actual implementation bindings"),
  ]);
  fixture.callee.activation = original;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("activation keys admit selected bindings before reading implementation bindings", async () => {
  const { verifyActivation } = await import("../../packages/host/dist/ir-tir/verify-applications.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const { accountFailure, createAccount, remainingWork } = await import("../../packages/host/dist/dataflow/index.js");
  const { callee, call } = callScenario();
  const selected = callee.activation.bindings.bindings;
  const implementation = callee.decision.implementationBindings;
  const bindingWork = 2 + selected.methodBindings[0].parameter.length;
  const work = 3 + 2 * bindingWork;
  const limits = { maximumWork: work, maximumResultEntries: 12 };
  function inspect(allowance, body = callee.activation.body) {
    const reads = [];
    const account = createAccount(allowance);
    const actual = { activation: { body, get bindings() {
      reads.push("artifact");
      return { kind: "instantiated", get bindings() { reads.push("selected"); return selected; } };
    } }, decision: { ...callee.decision, get implementationBindings() { reads.push("implementation"); return implementation; } } };
    const findings = [];
    const result = verifyActivation(actual, call, (rule, _node, detail) => findings.push([rule, detail]), tirReadyReadAdmission(account));
    return { result, reads, findings, account };
  }
  const exact = inspect(limits);
  assert.deepEqual(exact.result, { kind: "complete", valid: true });
  assert.equal(remainingWork(exact.account), 0);
  assert.deepEqual(exact.reads, ["artifact", "selected", "implementation"]);
  for (let maximumWork = 0; maximumWork < work; maximumWork += 1) {
    const cut = inspect({ ...limits, maximumWork });
    assert.equal(cut.result.kind, "resource-stop");
    assert.equal(cut.result.stop === accountFailure(cut.account), true);
    assert.deepEqual(cut.reads, exact.reads.filter((_label, index) => maximumWork >= [1, 2, bindingWork + 3][index]));
  }
  for (let maximumResultEntries = 0; maximumResultEntries < 12; maximumResultEntries += 1) {
    const cut = inspect({ ...limits, maximumResultEntries });
    assert.equal(cut.result.kind, "resource-stop");
    assert.equal(cut.result.stop === accountFailure(cut.account), true);
    assert.deepEqual(cut.reads, exact.reads.slice(0, maximumResultEntries < 6 ? 2 : 3));
  }
  const crossed = inspect({ maximumWork: 0, maximumResultEntries: 0 }, "B[D[M[P[p];m];other];function;0]");
  assert.deepEqual(crossed.result, { kind: "complete", valid: false });
  assert.deepEqual(crossed.reads, []);
  assert.deepEqual(crossed.findings, [["call-endpoints", "callee activation does not retain its actual API body"]]);
});

test("a nonactivated callee retains actual endpoints and states no captured locations", async () => {
  const { verifyActivation } = await import("../../packages/host/dist/ir-tir/verify-applications.js");
  const fixture = callScenario();
  fixture.callee.activation = null;
  bodyScopes(fixture.input, fixture.body).splice(3, 1);
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  assert.deepEqual(verifyActivation(fixture.callee, fixture.call, (_rule, _node, detail) => assert.fail(detail),
    admitFixtureRead()), { kind: "complete", valid: true });
  assert.equal(Object.hasOwn(fixture.callee, "captures"), false, "a resolved callee has no list of captured locals");
});

test("two contextual property components in one literal retain distinct authentic tables", () => {
  const fixture = contextualLiteralScenario();
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  assertCompleteValue(fixture.queries, fixture.facts.map(fact => ({ instance: fact.instance, occurrence: fact.occurrence })));
  assert.equal(fixture.facts[0].table.receiver, 1);
  assert.equal(fixture.facts[1].table.receiver, 2);
  assert.equal(fixture.body.root.statements.nodes[0].node.expression.tsonic.type, 0);
  assert.equal(fixture.body.root.statements.nodes[0].node.expression.tsonic.convertedType, 0);
});

test("swapping contextual property associations is not repaired from the enclosing literal type", () => {
  const fixture = contextualLiteralScenario();
  const first = fixture.facts[0].table;
  fixture.facts[0].table = fixture.facts[1].table;
  fixture.facts[1].table = first;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    nodeViolation("member-origin", 3, "member selection does not retain a real member key and its actual declared origins"),
    nodeViolation("member-origin", 6, "member selection does not retain a real member key and its actual declared origins"),
  ]);
});

for (const [name, position] of [["parametric", 0], ["bound-string", 1], ["bound-int32", 2]]) {
  test(`actual ${name} instance selects its own same-node property association and receiver context`, () => {
    const fixture = genericObjectScenario();
    const body = [fixture.functionTemplate, ...fixture.instances][position];
    assertCompleteValue(verifyBody(fixture.inputFor(body), body), []);
    assertCompleteValue(fixture.queries, [{ instance: fixture.facts[position].instance, occurrence: { kind: "selection", node: 10, ordinal: 0 } }]);
    assert.equal(fixture.facts[position].table.receiver, position + 5);
    assert.equal(fixture.facts[position].table.members[0].read, position + 1);
  });
}

test("same authored node and body under another bound environment do not satisfy memberTableOf", () => {
  const fixture = genericObjectScenario();
  const body = fixture.instances[0];
  fixture.facts[1].instance = { body: fixture.functionBody, bindings: fixture.instances[1].bindings };
  assertCompleteValue(verifyBody(fixture.inputFor(body), body), [nodeViolation("member-origin", 10,
    "member selection does not retain a real member key and its actual declared origins")]);
});

test("an owner change cannot authenticate itself through unchanged body and template keys", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  body.owner = "D[M[P[p];m];foreign]";
  assertCompleteValue(verifyBody(input, body), [
    bodyViolation("body-owner", "body identity and owner do not retain the actual original body"),
    bodyViolation("nested-template-identity", "published template is not the authentic body's canonical shared module subtree"),
    bodyViolation("cross-owner-qualified", "definition reference does not name an actual declaration"),
    bodyViolation("binding-vector-complete", "binding environment does not retain its genuine declaration scope"),
  ]);
});

test("the actual source module remains authoritative for typed publication identity", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  input.module.module = "M[P[p];other]";
  assertCompleteValue(verifyBody(input, body), [nodeViolation("module-node-identity", 0,
    "body does not retain its module identity and canonical parametric subtree")]);
});

test("an equal-looking copy is not the shared canonical parametric module subtree", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  body.root = structuredClone(body.root);
  assertCompleteValue(verifyBody(input, body), [
    nodeViolation("module-node-identity", 0, "body does not retain its module identity and canonical parametric subtree"),
    bodyViolation("nested-template-identity", "published template is not the authentic body's canonical shared module subtree"),
  ]);
});

test("a duplicate canonical publication is rejected even when both entries are the exact same object", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  input.module.bodies.push(body);
  assertCompleteValue(verifyBody(input, body), [
    bodyViolation("template-shared-once", "canonical publication contains a duplicate artifact key or does not contain the selected body exactly once"),
    bodyViolation("template-shared-once", "actual source body has more than one canonical parametric template"),
  ]);
});

test("an instantiated publication cannot replace its required authentic parametric template", () => {
  const body = emptyModuleBody();
  body.bindings = { kind: "instantiated", bindings: emptyBindings() };
  const input = emptyVerificationInput(body, [], 3);
  assertCompleteValue(verifyBody(input, body), [
    bodyViolation("template-shared-once", "actual source body has no canonical parametric template in the publication"),
    nodeViolation("nested-template-identity", 0, "typed template does not retain its real authored body and shared syntax identity"),
  ]);
});

test("canonical template order retains the actual source body's publication order", () => {
  const fixture = genericFunctionScenario();
  fixture.module.bodies = [fixture.functionTemplate, fixture.outer, ...fixture.instances];
  assertCompleteValue(verifyBody(fixture.inputFor(fixture.outer), fixture.outer), [bodyViolation("stable-order",
    "canonical template publication does not retain actual source body order")]);
});

test("the closed typed body graph cannot invent a missing completion type reference", () => {
  const body = emptyModuleBody();
  body.completion = 99;
  assertCompleteValue(verifyBody(emptyVerificationInput(body), body), [bodyViolation("type-closed",
    "typed reference does not reach a present closed type/signature graph")]);
});

test("a genuine recursive type reference graph is closed without an invented verifier depth budget", () => {
  const body = emptyModuleBody();
  body.completion = 1;
  const input = emptyVerificationInput(body);
  input.types.terms.push({ kind: "array", element: 1, readonly: false });
  assertCompleteValue(verifyBody(input, body), []);
});

for (const term of [
  { kind: "literal", value: { kind: "number", value: { numerator: 1n, denominator: 1n, negativeZero: false } }, base: 1 },
  { kind: "union", members: [0, 1] },
  { kind: "intersection", members: [0, 1] },
  { kind: "optional", value: 0 },
  { kind: "fixed-array", element: 1, extent: { length: 9007199254740993n, runtimeBase: "bigint" } },
  { kind: "tuple", elements: [
    { kind: "required", type: 1, declaration: null }, { kind: "optional", type: 1, declaration: null },
    { kind: "rest", type: 1, declaration: null },
  ], readonly: false },
  { kind: "shape", members: [{ key: { kind: "text", value: "value" },
    origins: [{ kind: "declared", declaration: ownerId }], readOrigins: [{ kind: "declared", declaration: ownerId }],
    writeOrigins: [{ kind: "declared", declaration: ownerId }], kind: "property", read: 1, write: 1, optional: false, readonly: false }],
  indexes: [{ origin: { kind: "item", value: { owner: ownerId, node: 0 } }, key: 0, read: 1, write: 1, readonly: false }], calls: [0], constructs: [1] },
  { kind: "callable", calls: [0], constructs: [1] },
  { kind: "declared", definition: "D[M[P[core];types];Container]", arguments: [1], facet: "instance", extent: null },
  { kind: "enum", definition: "D[M[P[core];types];Choice]" },
  { kind: "param", parameter: typeParameterDeclaration(ownerId, 0) },
  { kind: "self", owner: ownerId },
  { kind: "projection", source: 0, projection: { kind: "awaited" } },
]) {
  test(`the real closed table ${term.kind} arm retains every referenced type/signature edge`, () => {
    const body = emptyModuleBody();
    body.completion = 2;
    const input = emptyVerificationInput(body);
    input.types.terms.push({ kind: "primitive", primitive: "int32" }, term);
    input.types.signatures.push({ ...input.types.signatures[0], id: 1, kind: "construct" });
    const nominals = new Map([
      ["D[M[P[core];types];Container]", { kind: "declared", facets: ["instance", "value"] }],
      ["D[M[P[core];types];Choice]", { kind: "enum", facets: ["instance", "value"] }],
    ]);
    input.nominalOf = definition => nominals.get(definition) ?? null;
    assertCompleteValue(verifyBody(input, body), []);
  });
}

test("an actual construction-reference reaches its real array-pattern source without inventing an element node", () => {
  const fixture = memberScenario("construction");
  fixture.input.types.terms.push({ kind: "construction-reference", definition: { occurrence: { body: bodyId, node: 2 }, captures: [] }, arguments: [0] });
  fixture.body.completion = fixture.input.types.terms.length - 1;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("the closed signature graph includes its real receiver, parameter, constraint, default and composition edges", () => {
  const body = emptyModuleBody();
  body.signature = 1;
  const input = emptyVerificationInput(body);
  input.types.signatures.push({ id: 1, declaration: ownerId,
    owner: { kind: "body", value: { body: bodyId, node: 0 } }, composition: { kind: "intersection", signatures: [0] },
    kind: "call", typeParameters: [{ declaration: typeParameterDeclaration(ownerId, 0), constraint: 0, default: 0 }],
    receiver: 0, parameters: [{ declaration: ownerId, kind: "required", type: 0, passing: "by-value", initializer: null, acceptsOmission: false }], result: 0 });
  assertCompleteValue(verifyBody(input, body), []);
});

test("an actual open producer variable cannot become a closed TIR completion endpoint", () => {
  const body = emptyModuleBody();
  body.completion = 1;
  const input = emptyVerificationInput(body);
  input.types.terms.push({ kind: "open", group: `G[${bodyId}]`, variable: 0 });
  assertCompleteValue(verifyBody(input, body), [bodyViolation("type-closed",
    "typed reference does not reach a present closed type/signature graph")]);
});

test("a reachable actual error type requires the current matching source error diagnostic", () => {
  const body = emptyModuleBody();
  body.completion = 1;
  const input = emptyVerificationInput(body);
  input.types.terms.push({ kind: "error" });
  assertCompleteValue(verifyBody(input, body), [bodyViolation("error-diagnostic",
    "error type is not accompanied by an actual error diagnostic at its source origin")]);
  input.diagnostics.push({ code: { kind: "checker", number: 999, rendered: "TS999" }, severity: "error",
    site: { kind: "source", origin: origin() }, source: null, evidence: [], message: "actual source error",
    arguments: [], related: [], fix: null });
  assertCompleteValue(verifyBody(input, body), []);
});

test("a real outer capture retains its actual foreign-local existence boundary", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  const capture = { body: "B[D[M[P[foreign];source];f];function;0]", local: 0 };
  body.captures = [{ local: capture, capture: "captured-location" }];
  input.source.bodies[0].captures = [capture];
  assertCompleteValue(verifyBody(input, body), [bodyViolation("cross-owner-qualified",
    "local reference does not name an actual local in its declared body")]);
  input.localExists = reference => reference.body === capture.body && reference.local === 0;
  assertCompleteValue(verifyBody(input, body), []);
});

test("an enclosing body cannot claim the evidence occurrence of its genuine nested body", () => {
  const fixture = genericFunctionScenario();
  fixture.outer.evidence = [{ ...typeEvidence({ kind: "dynamic" }),
    component: { kind: "body", value: { body: bodyId, node: 9 } } }];
  assertCompleteValue(verifyBody(fixture.inputFor(fixture.outer), fixture.outer), [
    bodyViolation("cross-owner-qualified", "source reference does not name an actual node in its declared owner"),
    bodyViolation("node-reference", "qualified node does not name an actual node in its declared body"),
    bodyViolation("nested-boundary", "body evidence crosses an authentic nested-body root or leaves its own body subtree"),
    bodyViolation("evidence-reference", "type verifier: cross-owner-qualified"),
    bodyViolation("evidence-reference", "body evidence does not select an occurrence in its actual own-body boundary"),
  ]);
});

test("nullable authored callable-body presence is structural, not a missing-required-field fabrication", () => {
  const fixture = genericFunctionScenario();
  fixture.functionTemplate.root.body = null;
  assertCompleteValue(verifyBody(fixture.inputFor(fixture.functionTemplate), fixture.functionTemplate), [
    nodeViolation("kind-children-shape", 2, "typed syntax does not retain the authored kind, fields and child presence"),
  ]);
});

test("nonfinite or reversed actual source intervals are not retained as valid geometry", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  body.root.endOfFileToken.loc.end = -1;
  assertCompleteValue(verifyBody(input, body), [nodeViolation("origin-range", 1,
    "typed origin or lexical range does not retain the actual source interval")]);
});

test("a present but wrong parent is distinct from an absent node reference", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  body.root.endOfFileToken.parent = 1;
  assertCompleteValue(verifyBody(input, body), [nodeViolation("parent-reference", 1,
    "typed node parent differs from the real authored parent")]);
});

test("a missing parent retains both genuine parent-preservation and node-reference findings", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  body.root.endOfFileToken.parent = 99;
  assertCompleteValue(verifyBody(input, body), [
    nodeViolation("parent-reference", 1, "typed node parent differs from the real authored parent"),
    nodeViolation("node-reference", 1, "node identity does not name an actual node in its module arena"),
  ]);
});

test("internally consistent renumbering still retains every authored-identity and inserted-node finding", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  body.root.endOfFileToken.id = 2;
  assertCompleteValue(verifyBody(input, body), [
    nodeViolation("authored-node-ids-preserved", 2, "typed node identity differs from the actual authored node at this position"),
    nodeViolation("no-inserted-nodes", 2, "typed syntax includes a node not present in the actual source arena"),
    nodeViolation("node-in-body-range", 2, "typed syntax contains a real or invented node outside its actual original body subtree"),
    nodeViolation("node-reference", 2, "node identity does not name an actual node in its module arena"),
  ]);
});

for (const shared of [false, true]) {
  test(`the genuine ${shared ? "shared" : "distinct"} authored sibling identities preserve their exact arena association`, () => {
    const fixture = siblingIdentityScenario(shared, shared);
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  });
}

test("a deferred embedding rejects another present source or destination type", () => {
  const scenario = deferredConversionScenario();
  const { deferred, body, input, value } = scenario;
  const { invocation } = deferred;
  const actual = invocation.input.from;
  assertCompleteValue(verifyBody(input, body), []);
  for (const endpoint of ["from", "to"]) {
    invocation.input[endpoint] = { ...actual, type: 0 };
    assertCompleteValue(verifyBody(input, body), [nodeViolation("conversion-deferred", value.id,
      "deferred embedding must retain its actual unopened value and destination types")]);
    invocation.input[endpoint] = actual;
  }
  assertCompleteValue(verifyBody(input, body), []);
});
test("one typed arena node cannot collapse two different authentic authored sibling identities", () => {
  const fixture = siblingIdentityScenario(false, true);
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("authored-node-ids-preserved", 1,
    "typed node identity differs from the actual authored node at this position")]);
  fixture.body.root.statements.nodes[1] = readyStatement({ ...fixture.second });
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});
test("two typed arena objects cannot replace one actually shared authored sibling", () => {
  const fixture = siblingIdentityScenario(true, false);
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    nodeViolation("module-node-identity", 1, "chapter has conflicting authored occurrences"),
    nodeViolation("no-inserted-nodes", 1, "typed syntax duplicates an actual authored arena node"),
  ]);
  fixture.body.root.statements.nodes[1] = readyStatement(fixture.firstTyped);
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});


test("local dense identity and actual local-slot existence remain distinct full-vector checks", () => {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  body.locals[0].id = 1;
  assertCompleteValue(verifyBody(fixture.inputFor(body), body), [
    bodyViolation("local-dense", "local records are not dense in their actual body order", fixture.functionBody),
    bodyViolation("local-storage", "local identity does not select a real local storage slot", fixture.functionBody),
  ]);
});

test("a formal's actual finalized storage cannot disagree with its genuine local slot", () => {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  body.params[0].tsonic.storage = 2;
  assertCompleteValue(verifyBody(fixture.inputFor(body), body), [
    bodyViolation("local-storage", "parameter storage does not retain its real local slot", fixture.functionBody),
    nodeViolation("binding-storage", 5, "binding occurrence does not retain its actual qualified local storage slot"),
  ]);
});

test("the authored Parameter occurrence must retain the actual body-local storage association", () => {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  body.root.parameters.nodes[0].tsonic.storage = 2;
  assertCompleteValue(verifyBody(fixture.inputFor(body), body), [
    bodyViolation("local-storage", "parameter storage does not retain its real local slot", fixture.functionBody),
    nodeViolation("binding-storage", 5, "binding occurrence does not retain its actual qualified local storage slot"),
  ]);
});

test("a type-correct formal role change does not retain the original parameter inventory", () => {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  body.params[0].tsonic.role = "optional";
  assertCompleteValue(verifyBody(fixture.inputFor(body), body), [
    bodyViolation("parameter-order", "parameter records do not retain the actual declared formal order", fixture.functionBody),
    nodeViolation("parameter-order", 5, "parameter occurrence does not retain its actual declared formal and local association"),
  ]);
});

for (const defect of ["missing", "foreign-kind", "foreign-node", "foreign-owner", "foreign-parent", "missing-local"]) {
  test(`selected formal headers require the genuine checked item association: ${defect}`, () => {
    const fixture = genericFunctionScenario();
    const body = fixture.functionTemplate;
    const input = fixture.inputFor(body);
    const original = input.nodeOf;
    const source = fixture.originalFunction.locals[0].declaration;
    const checked = original(source);
    if (defect === "foreign-owner") source.value.owner = fixture.definition;
    else if (defect === "missing-local") fixture.originalFunction.locals = [];
    else input.nodeOf = reference => reference.kind === "item" && reference.value.owner === fixture.valueDefinition
      ? defect === "missing" ? null : defect === "foreign-kind" ? fixture.checkedFunction
        : defect === "foreign-node" ? { ...checked, id: checked.id + 100 }
          : { ...checked, tsonic: { ...checked.tsonic, parent: fixture.valueDefinition } }
      : original(reference);
    const findings = verifyBody(input, body);
    assert.equal(findings.some(value => value.rule === "parameter-order"), true, defect);
  });
}

test("a duplicate selected header has no invented second checked formal", () => {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  body.params = [body.params[0], body.params[0]];
  assert.equal(verifyBody(fixture.inputFor(body), body).some(value => value.rule === "parameter-order"), true);
});

test("a parametric body reuses its exact canonical selected header rather than a detached equal copy", () => {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  assertCompleteValue(verifyBody(fixture.inputFor(body), body), []);
  const canonical = body.params[0];
  body.params = [structuredClone(canonical)];
  assert.equal(verifyBody(fixture.inputFor(body), body).some(value => value.rule === "module-node-identity"), true);
  body.params = [canonical];
  assertCompleteValue(verifyBody(fixture.inputFor(body), body), []);
});

test("binding verification reads only the actual owning formal inventory, not unrelated checked bodies", async () => {
  const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
  const { verifyBindingSlots } = await import("../../packages/host/dist/ir-tir/verify-instances.js");
  const { walkSyntaxTree } = await import("../../packages/host/dist/ir-hir/index.js");
  const producer = await loadFrontFixture();
  const unrelated = producer.checkedModuleOf(Array.from({ length: 16 }, (_, index) =>
    `export function unrelated${index}(value: number): number { return value; }`).join("\n")).checked;
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  const input = fixture.inputFor(body);
  const sources = new Map(input.source.bodies.map(source => [source.body, source]));
  for (const source of unrelated.bodies) {
    sources.set(source.body, source);
    Object.defineProperty(source, "params", { get: () => assert.fail("an unrelated checked formal inventory was read") });
  }
  const actual = fixture.originalFunction.params;
  let reads = 0;
  Object.defineProperty(fixture.originalFunction, "params", { get: () => { reads++; return actual; } });
  const findings = [];
  const emit = (rule, node, detail) => findings.push({ rule, node: node?.id ?? null, detail });
  const structure = structureOf(body);
  verifyBindingSlots(body, structure, fixture.functionNodes, sources, input.module.bodies, input, emit, admitFixtureRead());
  assert.deepEqual(findings, []);
  assert.equal(reads, 1, "the same ready owning parameter row inventory is indexed once");
  sources.delete(body.body);
  verifyBindingSlots(body, structure, fixture.functionNodes, sources, input.module.bodies, input, emit, admitFixtureRead());
  assert.equal(findings.some(value => value.rule === "parameter-order"), true,
    "a missing owning inventory is not silently accepted as a parameter match");
});

test("capture binding verification indexes each demanded owner's formal local relation once", async () => {
  const { verifyBindingSlots } = await import("../../packages/host/dist/ir-tir/verify-instances.js");
  const { encodeDefId } = await import("../../packages/host/dist/ids/index.js");
  for (const count of [8, 64, 256]) {
    const fixture = genericFunctionScenario();
    const body = fixture.functionTemplate;
    const input = fixture.inputFor(body);
    const outer = input.source.bodies.find(source => source.body === bodyId);
    let localReads = 0;
    let inventoryReads = 0;
    const formals = Array.from({ length: count }, (_, index) => ({
      get local() { localReads++; return index; }, declaration: encodeDefId({ module: moduleId,
        segments: [{ name: `formal${index}`, ordinal: 0 }] }), role: "required",
      passing: index % 2 === 0 ? "borrow-mut" : "by-value", initializer: null,
    }));
    outer.locals = Array.from({ length: count + 2 }, (_, index) => ({ id: index,
      declaration: { kind: "body", value: { body: bodyId, node: 0 } }, name: `p${index}`,
      role: index === count + 1 ? "capture" : "parameter", checkerSlot: available(0), capturedFrom: null, mutable: false }));
    Object.defineProperty(outer, "params", { get: () => { inventoryReads++; return formals; } });
    const captures = outer.locals.map(local => ({ body: bodyId, local: local.id }));
    fixture.checkedFunction.tsonic.captures = captures;
    const evidence = { type: 3, component: { kind: "body", value: { body: body.body, node: body.root.id } },
      category: { kind: "known", category: "number" }, numeric: null, sum: null, nominal: null, pointer: null };
    const saved = captures.map((local, index) => ({ local, value: evidence, reassignable: false,
      incoming: index < count ? { kind: "parameter", passing: formals[index].passing }
        : index === count ? { kind: "binding" } : { kind: "parameter", passing: "move" } }));
    const deferred = captures => ({ kind: "deferred", deferred: { result: 4, invocation: { rule: "closure", input: {
      context: { occurrence: { body: body.body, node: body.root.id }, origin: origin(), bindings: body.lexicalBindings },
      callable: { ...evidence, type: 4, category: { kind: "known", category: "callable" } }, captures } } } });
    body.root.tsonic.closure = deferred(saved);
    const findings = [];
    const emit = (rule, node) => findings.push({ rule, node: node?.id ?? null });
    const sources = new Map(input.source.bodies.map(source => [source.body, source]));
    verifyBindingSlots(body, structureOf(body), fixture.functionNodes, sources, input.module.bodies, input, emit, admitFixtureRead());
    assert.deepEqual(findings, []);
    assert.equal(inventoryReads, 1, "all captured formals borrow the same actual demanded-owner inventory");
    assert.equal(localReads, count * 2, "one formal index read and one exact local match per captured formal");
    for (const index of [count - 1, count]) {
      findings.length = 0;
      body.root.tsonic.closure = deferred(saved.map((capture, position) => position === index
        ? { ...capture, incoming: position === count ? { kind: "parameter", passing: "by-value" } : { kind: "binding" } } : capture));
      verifyBindingSlots(body, structureOf(body), fixture.functionNodes, sources, input.module.bodies, input, emit, admitFixtureRead());
      assert.equal(findings.some(finding => finding.rule === "closure-capture-binding"), true,
        "a pattern-bound child remains its own binding and a real formal retains its exact passing evidence");
    }
    findings.length = 0;
    body.root.tsonic.closure = deferred(saved.map((capture, index) => index === 0
      ? { ...capture, local: { ...capture.local, local: -0 }, incoming: { kind: "parameter", passing: "move" } } : capture));
    verifyBindingSlots(body, structureOf(body), fixture.functionNodes, sources, input.module.bodies, input, emit, admitFixtureRead());
    assert.equal(findings.some(finding => finding.rule === "capture-qualified"), true);
    assert.equal(findings.some(finding => finding.rule === "closure-capture-binding"), false,
      "a nonidentical local index cannot borrow another formal's passing evidence");
  }
});

test("a genuine default initializer retains syntax but not callable-body semantic ownership", () => {
  const fixture = genericFunctionScenario({ callable: 2, typeParameter: 3, typeName: 4, parameter: 5,
    parameterName: 6, block: 8, return: 9, value: 10, end: 11 });
  const body = fixture.functionTemplate;
  const input = fixture.inputFor(body);
  const defaultBody = `B[${fixture.valueDefinition};default-argument;0]`;
  const storage = fixture.types.terms.length;
  fixture.types.terms.push({ kind: "primitive", primitive: "bool" });
  const checked = { ...header(7, 5), kind: "TrueKeyword",
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(storage) } };
  const selected = { ...header(7, 5), kind: "TrueKeyword",
    tsonic: { ...typedValue(storage), role: "value" } };
  fixture.checkedFunction.parameters.nodes[0].initializer = checked;
  fixture.checkedFunction.parameters.nodes[0].tsonic.declaredType = available(storage);
  fixture.checkedFunction.parameters.nodes[0].tsonic.initializer = defaultBody;
  fixture.checkedFunction.body.statements.nodes[0].expression.tsonic.value = checkedValue(storage);
  fixture.originalFunction.params[0].role = "default";
  fixture.originalFunction.params[0].initializer = defaultBody;
  fixture.originalFunction.locals[0].checkerSlot = available(storage);
  fixture.itemNodes.get(fixture.valueDefinition).set(7, checked);
  for (const callable of [body, ...fixture.instances]) {
    const parameter = callable.params[0];
    parameter.initializer = { kind: "ready-default", root: callable === body ? selected : structuredClone(selected) };
    parameter.tsonic.role = "default";
    parameter.tsonic.initializer = defaultBody;
    parameter.tsonic.storage = storage;
    parameter.name.tsonic.storage = storage;
    callable.locals[0].storage = storage;
    callable.completion = storage;
    Object.assign(callable.root.body.statements.nodes[0].expression.tsonic, typedValue(storage));
  }
  for (const signature of fixture.types.signatures.slice(1)) {
    signature.parameters[0] = { ...signature.parameters[0], kind: "default", type: storage,
      initializer: defaultBody, acceptsOmission: true };
    signature.result = storage;
  }
  const signature = fixture.types.signatures.length;
  fixture.types.signatures.push({ id: signature, declaration: fixture.valueDefinition,
    owner: { kind: "item", value: { owner: fixture.valueDefinition, node: 5 } }, composition: null,
    kind: "call", typeParameters: [], receiver: null, parameters: [], result: storage });
  const sourceDefault = { ...fixture.originalFunction, body: defaultBody, owner: fixture.valueDefinition,
    params: [], locals: [], root: checked };
  const typedDefault = { ...body, body: defaultBody, owner: fixture.valueDefinition, params: [], locals: [],
    signature, root: selected };
  input.source.bodies.splice(1, 0, sourceDefault);
  input.module.bodies.splice(1, 0, typedDefault);
  const nodeOf = input.nodeOf;
  input.nodeOf = reference => reference.kind === "body" && reference.value.body === defaultBody
    ? reference.value.node === 7 ? checked : null : nodeOf(reference);
  assertCompleteValue(verifyBody(input, body), []);
  body.evidence.push({ type: storage, component: { kind: "body", value: { body: body.body, node: 7 } },
    category: { kind: "known", category: "boolean" }, numeric: null, sum: null, nominal: null, pointer: null });
  assert.equal(verifyBody(input, body).some(value => value.rule === "nested-boundary"), true,
    "the separately owned initializer occurrence cannot be claimed as callable execution evidence");
});

test("same-body capture invention retains both qualification and original-order failures", () => {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  body.captures.push({ local: { body: fixture.functionBody, local: 0 }, capture: "captured-location" });
  assertCompleteValue(verifyBody(fixture.inputFor(body), body), [
    bodyViolation("capture-qualified", "capture inventory does not name a real qualified outer local", fixture.functionBody),
    bodyViolation("stable-order", "capture and nested-body inventories do not retain actual source order", fixture.functionBody),
    bodyViolation("capture-rows-agree", "body capture rows do not state the outcome of the closure that creates the body", fixture.functionBody),
  ]);
});

test("placed initializer modes use the actual authored creator and qualified incoming storage without a closure value", async () => {
  const { verifyBindingSlots } = await import("../../packages/host/dist/ir-tir/verify-instances.js");
  const fixture = genericFunctionScenario();
  const outer = fixture.originalFunction;
  const initializer = `B[${fixture.valueDefinition};default-argument;0]`;
  const creator = fixture.checkedFunction.parameters.nodes[0];
  const checked = { ...header(7, creator.id), kind: "TrueKeyword",
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(0) } };
  creator.initializer = checked;
  creator.tsonic.initializer = initializer;
  const root = { ...header(7, creator.id), kind: "TrueKeyword", tsonic: { ...typedValue(0), role: "value" } };
  const captured = { body: outer.body, local: outer.locals[0].id };
  const body = { ...fixture.functionTemplate, body: initializer, owner: fixture.valueDefinition, root, params: [], locals: [],
    captures: [{ local: captured, capture: "captured-location" }] };
  const input = fixture.inputFor(fixture.functionTemplate);
  const nodeOf = input.nodeOf;
  const originals = new Map([[root.id, checked], [creator.id, creator]]);
  const sources = new Map([[outer.body, outer]]);
  const verify = () => {
    const findings = [];
    verifyBindingSlots(body, structureOf(body), originals, sources, input.module.bodies, input,
      (rule, node) => findings.push({ rule, node: node?.id ?? null }), admitFixtureRead());
    return findings;
  };
  assert.deepEqual(verify(), []);
  body.captures[0].capture = "captured-value";
  assert.equal(verify().some(row => row.rule === "closure-capture-binding"), true);
  outer.locals[0].mutable = false;
  assert.deepEqual(verify(), []);
  outer.params[0].passing = "byref-readwrite";
  assert.equal(verify().some(row => row.rule === "closure-capture-binding"), true);
  body.captures[0].capture = "captured-location";
  assert.deepEqual(verify(), []);
  const previous = outer.locals[0];
  outer.locals[0] = { ...previous, role: "capture", capturedFrom: { body: fixture.outer.body, local: 0 } };
  assert.deepEqual(checkTirAdmissionCuts(admitFixtureRead, (admit, read) =>
    verifyBindingSlots(body, structureOf(body), originals, sources, input.module.bodies,
      { ...input, nodeOf: reference => { read("nodeOf"); return input.nodeOf(reference); } },
      (_rule, _node, detail) => assert.fail(detail), admit)), ["nodeOf"]);
  outer.locals[0] = previous;
  input.nodeOf = () => null;
  assert.equal(verify().some(row => row.rule === "capture-qualified"), true);
  input.nodeOf = nodeOf;
  creator.tsonic.initializer = null;
  assert.equal(verify().some(row => row.rule === "capture-qualified"), true);
  creator.tsonic.initializer = initializer;
  creator.initializer = null;
  assert.equal(verify().some(row => row.rule === "capture-qualified"), true);
});

for (const form of ["whole", "empty", "unknown", "values", "empty-rest", "optional", "default"]) {
  test(`actual argument/formal transport retains the complete ${form} disposition`, () => {
    const fixture = argumentScenario(form);
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    if (form === "whole") {
      assertCompleteValue(fixture.parts, [{ kind: "spread", expression: 5, tuple: [2, 2] }]);
      assertCompleteValue(fixture.decision.parameters, [
        { kind: "argument", parameter: 0, argument: 0, component: 0, passing: "by-value" },
        { kind: "rest", parameter: 1, arguments: [0], passing: "by-value" },
      ]);
      assert.equal(fixture.call.arguments.nodes[0].expression.kind, "Identifier");
    }
    if (form === "empty") assertCompleteValue(fixture.parts, [{ kind: "spread", expression: 5, tuple: [] }]);
    if (form === "unknown") assertCompleteValue(fixture.parts, [{ kind: "spread", expression: 5, tuple: null }]);
  });
}

test("the actual omitted default initializer has one separate canonical publication query", () => {
  const fixture = argumentScenario("default");
  const publication = fixture.input.bodyOf;
  const queries = [];
  fixture.input.bodyOf = instance => { queries.push(instance); return publication(instance); };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  assertCompleteValue(queries, [{ body: "B[D[M[P[api];collections];f/default];default-argument;0]", bindings: { kind: "parametric" } }]);
});
test("a real missing omitted-initializer publication is not replaced by the calling body's own record", () => {
  const fixture = argumentScenario("default");
  fixture.input.bodyOf = () => null;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("nested-instance-key", 2,
    "instance does not select a real canonical body with the complete artifact environment")]);
});

test("overloaded zero-argument calls retain the actual optional, default and empty-rest API slot", () => {
  for (const form of ["optional", "default", "empty-rest"]) {
    const fixture = argumentScenario(form);
    const advertisedId = fixture.input.types.signatures.length;
    fixture.input.types.signatures.push({ ...fixture.input.types.signatures[1], id: advertisedId, parameters: [] });
    fixture.decision.advertised.signature = advertisedId;
    fixture.captured.resolvedSignature.value = advertisedId;
    fixture.input.source.bodies[0].candidateLists[0].candidates[0].appliedSignature.value = advertisedId;
    fixture.input.types.terms[1].calls = [advertisedId];
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [], `${form}: implementation formals, not overload arity, own transport`);
    fixture.decision.parameters = [];
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [
      nodeViolation("argument-total", 2, "application dispositions are not total over the real API formals and receiver"),
    ], `${form}: decision and transport report the same complete public finding once through the existing exact-key emitter`);
  }
});

for (const passing of ["by-value", "byref-readonly", "byref-readwrite", "byref-writeonly-must-init", "borrow-shared", "borrow-mut", "move"]) {
  test(`closed API/formal/actual argument transport retains ${passing} without a passing-mode guess`, () => {
    const fixture = argumentScenario("unknown", passing);
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    assert.equal(fixture.decision.parameters[0].passing, passing);
    assert.equal(fixture.parameters[0].passing, passing);
  });
}


test("missing real parameter dispositions retain the full argument-total finding", () => {
  const fixture = argumentScenario();
  fixture.application.arguments = [];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("argument-total", 2,
    "application dispositions are not total over the real API formals and receiver")]);
});

test("a provided disposition cannot silently select another actual formal ordinal", () => {
  const fixture = argumentScenario();
  fixture.application.arguments[0].parameter = 1;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("argument-parameter-order", 2,
    "argument and mapping parameters do not retain formal order")]);
});

test("a mapping passing mismatch is not repaired from the actual captured argument mode", () => {
  const fixture = argumentScenario();
  fixture.decision.parameters[0].passing = "move";
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("argument-passing", 2,
    "argument mapping does not retain the formal passing mode")]);
});

test("optional absence is not an empty-rest disposition", () => {
  const fixture = argumentScenario("optional");
  fixture.application.arguments[0].value = { kind: "empty-rest" };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("omission-valid", 2,
    "omission does not match the selected capability, default initializer or rest formal")]);
});

test("ordinary/rest/spread parts retain their actual authored evaluation order", () => {
  const fixture = argumentScenario("values");
  fixture.application.arguments[0].parts = [fixture.parts[2], fixture.parts[1], fixture.parts[0]];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("authored-order-preserved", 2,
    "argument transport does not retain the original authored argument sequence")]);
});

test("a known empty authored spread cannot become an unknown tuple", () => {
  const fixture = argumentScenario("empty");
  fixture.parts[0].tuple = null;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("empty-spread-preserved", 2,
    "authored empty spread is not retained in the whole spread tuple and rest source indices")]);
});

test("dropping an empty spread retains both actual transport and empty-source findings", () => {
  const fixture = argumentScenario("empty");
  fixture.application.arguments[0].parts = [];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    nodeViolation("authored-order-preserved", 2, "argument transport does not retain the original authored argument sequence"),
    nodeViolation("empty-spread-preserved", 2, "authored empty spread is not retained in the whole spread tuple and rest source indices"),
  ]);
});

test("several real tuple components join once to their retained whole rest spread", () => {
  const fixture = argumentScenario("whole");
  const call = fixture.body.root.statements.nodes[0].node.expression;
  const application = call.tsonic.application.decision;
  const decision = application.callee.decision;
  const signature = fixture.input.types.signatures[1];
  const rest = signature.parameters[1];
  signature.parameters = [signature.parameters[0], { ...signature.parameters[0], declaration: "D[M[P[api];collections];f/head2]" }, rest];
  decision.parameters = [decision.parameters[0], { kind: "argument", parameter: 1, argument: 0, component: 1, passing: "by-value" },
    { kind: "rest", parameter: 2, arguments: [0], passing: "by-value" }];
  application.arguments = [application.arguments[0], { kind: "provided", parameter: 1, expression: 5 },
    { ...application.arguments[1], parameter: 2 }];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  decision.parameters[0].component = 1;
  decision.parameters[1].component = 0;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("authored-order-preserved", 2,
    "argument transport does not retain the original authored argument sequence")]);
});

for (const disposition of ["true", "false", "dynamic"]) {
  test(`actual ${disposition} conditional branches retain their own selected/never demand contexts`, () => {
    const fixture = conditionalScenario(disposition);
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  });
}

test("a claimed control cannot replace the actual authored condition and silently repair its children", () => {
  const fixture = conditionalScenario("true");
  fixture.typed.tsonic.selection.control = 5;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    nodeViolation("controlled-demand", 2, "selection does not retain its authored control and branch endpoints"),
    nodeViolation("controlled-demand", 5, "demand does not retain its actual enclosing control, branch and condition"),
    nodeViolation("controlled-demand", 7, "demand does not retain its actual enclosing control, branch and condition"),
  ]);
});

test("a never-evaluated conditional branch is not an unconditional demand", () => {
  const fixture = conditionalScenario("true");
  fixture.typed.whenFalse.tsonic.demand = { kind: "always" };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("controlled-demand", 7,
    "controlled branch does not retain its selected or never-evaluated demand")]);
});

test("a selected branch cannot substitute an unrelated actual control node", () => {
  const fixture = conditionalScenario();
  fixture.typed.whenTrue.tsonic.demand.control = 7;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("controlled-demand", 5,
    "demand does not retain its actual enclosing control, branch and condition")]);
});

test("actual native operator endpoints retain their real lexical permission scope", () => {
  const fixture = operationScenario();
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("missing lexical scopes retain the complete source-inventory and operation cofindings", () => {
  const fixture = operationScenario();
  const scopes = fixture.body.scopes;
  fixture.body.scopes = [];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    bodyViolation("permission-scope", "lexical scope inventory does not retain actual authored scope order and ownership"),
    nodeViolation("permission-scope", 2, "operation permission scope is not an actual enclosing lexical scope"),
  ]);
  fixture.body.scopes = scopes;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("a selected operation cannot invent a different actual occurrence result", () => {
  const fixture = operationScenario();
  fixture.operation.decision.result = 0;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("operation-type", 2,
    "selected occurrence operation does not retain its value result endpoint")]);
});

test("a selected native operator retains its authored operand count and value endpoints", () => {
  const fixture = operationScenario();
  fixture.operation.decision.operands = [];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("operation-type", 2,
    "selected operation does not retain the authored operand count and value endpoints")]);
});

test("an operation permission cannot select a present nonscope expression as its lexical owner", () => {
  const fixture = operationScenario();
  fixture.operation.permissionScope = 3;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("permission-scope", 2,
    "operation permission scope is not an actual enclosing lexical scope")]);
});

test("a mismatched lexical permission inventory preserves both actual data and enclosing-scope failures", () => {
  const fixture = operationScenario();
  fixture.body.scopes[0].attributes.push({ declaration: ownerId, occurrence: { kind: "body", value: { body: bodyId, node: 0 } }, arguments: [] });
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    bodyViolation("permission-scope", "lexical scope inventory does not retain actual authored scope order and ownership"),
    nodeViolation("permission-scope", 2, "operation permission scope is not an actual enclosing lexical scope"),
  ]);
});

for (const nodes of [[], [2], [2, 3], [3, 2]]) {
  test(`actual lexical attribute argument order [${nodes.join(",")}] retains the complete permission fact`, () => {
    const fixture = operationScenario();
    const attribute = () => ({ declaration: ownerId, occurrence: { kind: "body", value: { body: bodyId, node: 0 } },
      arguments: nodes.map(node => ({ kind: "body", value: { body: bodyId, node } })) });
    fixture.body.scopes[0].attributes = [attribute()];
    fixture.input.source.bodies[0].scopes[0].attributes = [attribute()];
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  });
}
for (const field of ["occurrence", "argument"]) {
  test(`a lexical attribute cannot substitute a different genuine ${field} from the same body`, () => {
    const fixture = operationScenario();
    const attribute = () => ({ declaration: ownerId, occurrence: { kind: "body", value: { body: bodyId, node: 0 } },
      arguments: [{ kind: "body", value: { body: bodyId, node: 2 } }] });
    fixture.body.scopes[0].attributes = [attribute()];
    fixture.input.source.bodies[0].scopes[0].attributes = [attribute()];
    if (field === "occurrence") fixture.body.scopes[0].attributes[0].occurrence.value.node = 2;
    else fixture.body.scopes[0].attributes[0].arguments[0].value.node = 3;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [bodyViolation("permission-scope",
      "lexical scope attributes do not retain actual authored permission data")]);
  });
}

// A conversion carried out by an operation embeds by a conversion (`conversion-carried`).
const carriedComponent = { root: { kind: "body", value: { body: bodyId, node: 2 } }, path: [] };
const carriedEmbedding = { kind: "conversion", conversion: "numeric", check: { kind: "none" },
  proof: { steps: [{ from: carriedComponent, to: carriedComponent, rule: "numeric", premises: [] }], conclusion: 0 } };

function integerConversionScenario(destination = "int64", failure = null) {
  const fixture = operationScenario();
  fixture.input.types.terms.push({ kind: "primitive", primitive: destination });
  fixture.typed.tsonic.convertedType = 2;
  if (failure !== null) fixture.input.selectedNativeFacts = { ...nativeFactsFixture(), conversions: [checkedIntegerLaw("int32", destination, failure)] };
  return fixture;
}

test("a conversion's structural source is checked without replaying the embedding rule", () => {
  const fixture = integerConversionScenario();
  const operation = { permissionScope: null, decision: { kind: "selected", operation: { kind: "conversion", embedding: carriedEmbedding, from: 1, to: 2 },
    operands: [1], result: 2, execution: { kind: "pure" } } };
  fixture.typed.tsonic.conversion = { kind: "convert", role: "initialization", operation };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  operation.decision.operands = [0];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    nodeViolation("conversion-source", 2, "conversion does not retain its value source endpoint"),
    nodeViolation("operation-type", 2, "conversion operation does not retain its explicit operand and result endpoints")]);
});

test("identity conversion preserves its actual source and destination without a relation solver", () => {
  const fixture = operationScenario();
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  fixture.typed.tsonic.convertedType = 0;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("conversion-destination", 2,
    "conversion does not retain its destination endpoint")]);
  fixture.typed.tsonic.convertedType = 1;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("a conversion's structural destination is checked without guessing a receiver or relation", () => {
  const fixture = integerConversionScenario();
  const operation = { permissionScope: null, decision: { kind: "selected", operation: { kind: "conversion", embedding: carriedEmbedding, from: 1, to: 2 },
    operands: [1], result: 2, execution: { kind: "pure" } } };
  fixture.typed.tsonic.conversion = { kind: "convert", role: "initialization", operation };
  fixture.typed.tsonic.convertedType = 0;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("conversion-destination", 2,
    "conversion does not retain its destination endpoint")]);
});

test("a saved generic conversion retains its genuine rigid-parameter declaration and full captured environment", () => {
  const fixture = deferredConversionScenario();
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  assert.equal(fixture.context.bindings.methodBindings[0].kind, "rigid");
  assertCompleteValue(fixture.context.bindings.methodBindings[0].parameter, fixture.typeDefinition);
});

test("a saved conversion cannot substitute a different genuine occurrence as its own", () => {
  const fixture = deferredConversionScenario();
  fixture.context.occurrence.node = fixture.nodes.return;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    nodeViolation("conversion-deferred", 9, "deferred conversion does not retain its occurrence and result"),
    nodeViolation("deferred-parameters", 9,
      "saved invocation does not retain its occurrence and complete captured rigid-parameter support"),
  ]);
});

test("a saved conversion result is not silently repaired from its current value endpoint", () => {
  const fixture = deferredConversionScenario();
  fixture.deferred.result = 2;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    nodeViolation("conversion-deferred", 9, "deferred conversion does not retain its occurrence and result"),
    nodeViolation("conversion-deferred", 9, "deferred embedding must retain its actual unopened value and destination types"),
  ]);
});

test("a saved invocation cannot omit the genuine rigid parameter required by its reachable input type", () => {
  const fixture = deferredConversionScenario();
  fixture.context.bindings = emptyBindings();
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    nodeViolation("binding-vector-complete", 9, "type verifier: binding-vector-complete"),
    nodeViolation("deferred-parameters", 9,
      "saved invocation does not retain its occurrence and complete captured rigid-parameter support"),
  ]);
});

test("an actual refinement result retains the finalized value endpoint", () => {
  const fixture = operationScenario();
  fixture.typed.tsonic.narrowing = { kind: "identity", type: 1 };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  fixture.typed.tsonic.narrowing.type = 0;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("refinement-destination", 2,
    "refinement does not retain its value endpoint")]);
});

test("an error resolution needs the actual current source error diagnostic, not merely an integer", () => {
  const fixture = memberScenario("property-access");
  const receiver = fixture.body.root.statements.nodes[0].node.expression.expression;
  receiver.tsonic.resolution = { kind: "error", diagnostic: 0 };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("error-diagnostic", 3,
    "error resolution does not select an actual error diagnostic at its source origin")]);
  fixture.input.diagnostics = [{ code: { kind: "checker", number: 1234, rendered: "TS1234" }, severity: "error",
    site: { kind: "source", origin: origin() }, source: "checker", evidence: [], message: "authored source error",
    arguments: [], related: [], fix: null }];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

for (const [role, token] of [["arithmetic", "PlusToken"], ["comparison", "EqualsEqualsEqualsToken"],
  ["short-circuit", "AmpersandAmpersandToken"], ["assignment", "EqualsToken"], ["sequence", "CommaToken"]]) {
  test(`the closed ${role} binary role retains its actual authored operator`, () => {
    const fixture = binaryScenario(role, token);
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  });
}

test("a genuine wrong binary role is rejected independently of phase-record constructibility", () => {
  const fixture = binaryScenario("sequence", "PlusToken");
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("binary-role-operator", 2,
    "binary role does not match its authored operator token")]);
});

test("a property-name cannot replace an actual authored value occurrence", () => {
  const fixture = memberScenario("property-access");
  fixture.body.root.statements.nodes[0].node.expression.expression.tsonic = { role: "property-name", key: { kind: "text", value: "x" } };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    nodeViolation("occurrence-role", 3, "typed occurrence does not retain its authored occurrence role"),
    nodeViolation("name-role-position", 3, "name role does not match its original syntactic position"),
    nodeViolation("typed-value-occurrence", 3, "authored value occurrence has no typed value endpoints"),
  ]);
});

test("a real value evidence index retains its exact qualified occurrence component", () => {
  const fixture = operationScenario();
  const component = { kind: "body", value: { body: bodyId, node: 3 } };
  const evidence = { ...typeEvidence({ kind: "known", category: "number" }), type: 1, component };
  fixture.body.evidence = [evidence];
  fixture.operand.tsonic.evidenceIndex = 0;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  evidence.component = { kind: "body", value: { body: bodyId, node: 2 } };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("evidence-reference", 3,
    "value evidence does not retain its actual occurrence component")]);
});

for (const index of [-1, -0, 0.5, 1, Infinity]) {
  test(`a genuine invalid value evidence coordinate is not repaired: ${Object.is(index, -0) ? "-0" : index}`, () => {
    const fixture = operationScenario();
    fixture.operand.tsonic.evidenceIndex = index;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("evidence-reference", 3,
      "value evidence index and type do not select a present evidence record")]);
  });
}

test("body evidence ordering follows actual own-body occurrence order, not arbitrary type IDs", () => {
  const fixture = operationScenario();
  const at = node => ({ ...typeEvidence({ kind: "known", category: "number" }), type: 1,
    component: { kind: "body", value: { body: bodyId, node } } });
  fixture.body.evidence = [at(2), at(3)];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  fixture.body.evidence.reverse();
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [bodyViolation("evidence-order",
    "evidence vector does not retain actual own-body occurrence order")]);
});

for (const mismatch of ["kind", "asynchronous", "thrown"]) {
  test(`a real spread protocol retains its supplied structural ${mismatch} fact`, () => {
    const fixture = argumentScenario("empty");
    const spread = fixture.body.root.statements.nodes[0].node.expression.arguments.nodes[0];
    const protocol = spread.tsonic.protocol.decision;
    if (mismatch === "kind") protocol.kind = "iterate";
    if (mismatch === "asynchronous") protocol.asynchronous = true;
    if (mismatch === "thrown") protocol.thrown = 2;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation(
      mismatch === "thrown" ? "protocol-thrown-unknown" : "protocol-total", 4,
      mismatch === "thrown" ? "protocol thrown channel is not the canonical intrinsic unknown type"
        : "selected protocol does not retain its actual authored kind and asynchrony")]);
  });
}

test("a protocol step retains its genuine bodyless API result without inventing required roles", () => {
  const fixture = argumentScenario("empty");
  const spread = fixture.body.root.statements.nodes[0].node.expression.arguments.nodes[0];
  const callee = fixture.body.root.statements.nodes[0].node.expression.tsonic.application.decision.callee;
  const operation = { permissionScope: null, decision: { kind: "selected", operation: { kind: "library",
    declaration: callee.decision.api.declaration, bindings: emptyBindings() }, operands: [], result: 0,
    execution: { kind: "invocation", writesStorage: true, failure: "unwind" } } };
  spread.tsonic.protocol.decision.steps = [{ role: "next", operation, callee }];
  replaceScopeInventory(fixture.input, Array.from({ length: 7 }, emptyScope));
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  operation.decision.result = 2;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("protocol-total", 4,
    "protocol step operation and callee do not retain the same selected endpoint and result")]);
});

test("the saved protocol operation checks its own closed step results and canonical unknown", () => {
  const fixture = argumentScenario("empty");
  const call = fixture.body.root.statements.nodes[0].node.expression;
  const application = call.tsonic.application.decision.callee.decision;
  const identity = { kind: "protocol", protocol: "spread", asynchronous: false,
    steps: [{ role: "next", operation: { kind: "call", application }, operands: [5], result: 0 }],
    value: 2, completion: 0, yielded: null, sent: null, thrown: 0 };
  call.tsonic.operation = { kind: "decided", decision: { permissionScope: null,
    decision: { kind: "selected", operation: identity, operands: [], result: 0, execution: { kind: "pure" } } } };
  replaceScopeInventory(fixture.input, Array.from({ length: 6 }, emptyScope));
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  identity.steps[0].result = 2;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("protocol-total", 2,
    "protocol step operation and callee do not retain the same selected endpoint and result")]);
  identity.steps[0].result = 0;
  identity.thrown = 2;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("protocol-thrown-unknown", 2,
    "protocol thrown channel is not the canonical intrinsic unknown type")]);
});


test("the Typed verifier rejects an actual child cycle at its child path", () => {
  const body = emptyModuleBody();
  const root = { ...header(0), kind: "Block", statements: nodeList(), multiLine: false, tsonic: null };
  root.statements.nodes.push(root);
  body.root = root;
  assert.throws(() => verifyBody(emptyVerificationInput(body), body), { name: "TypeError",
    message: 'ir-tir: syntax cycle at $body["root"]["statements"]["nodes"][0]' });
});

test("layered legal sharing verifies each actual source node", () => {
  const depth = 128;
  const fixture = layeredSyntaxScenario(depth);
  for (const [level, node] of fixture.typed.entries()) {
    if (level + 1 === depth) break;
    assert.equal(node.statements.nodes[0] === node.statements.nodes[1], true);
  }
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("shared syntax uses first arena order for complete evidence vectors, never last incoming edge order", () => {
  const fixture = siblingIdentityScenario(false, false);
  fixture.body.root.statements.nodes.push(readyStatement(fixture.firstTyped));
  fixture.input.source.tree.statements.nodes.push(fixture.input.source.tree.statements.nodes[0]);
  const at = node => ({ ...typeEvidence({ kind: "dynamic" }), component: { kind: "body", value: { body: bodyId, node } } });
  fixture.body.evidence = [at(1), at(2)];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  fixture.body.evidence.reverse();
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [bodyViolation("evidence-order",
    "evidence vector does not retain actual own-body occurrence order")]);
});
for (const name of ["params", "evidence", "syntax"]) {
  test(`a genuine sparse ${name} vector is an exact-path Typed verifier defect`, () => {
    const body = emptyModuleBody();
    if (name === "syntax") body.root.statements.nodes = Array(1);
    else body[name] = Array(1);
    const verifyPath = name === "syntax" ? '$body["root"]["statements"]["nodes"][0]' : `$body["${name}"][0]`;
    assert.throws(() => verifyBody(emptyVerificationInput(body), body),
      { name: "TypeError", message: `ir-tir: sparse vector at ${verifyPath}` });
  });
}

test("100000 actual inline CategoryEvidence layers verify without input-depth recursion", () => {
  const body = emptyModuleBody();
  let category = { kind: "dynamic" };
  for (let depth = 0; depth < 100000; depth++) category = { kind: "choice", alternatives: [category] };
  body.evidence = [typeEvidence(category)];
  assertCompleteValue(verifyBody(emptyVerificationInput(body), body), [], "the same complete 100000-layer value is verified without recursion or refusal");
});

test("the Typed verifier rejects inline cycles but accepts shared inline values", () => {
  const alternatives = [];
  const cycle = { kind: "choice", alternatives };
  alternatives.push(cycle);
  const cyclicBody = emptyModuleBody();
  cyclicBody.evidence = [typeEvidence(cycle)];
  assert.throws(() => verifyBody(emptyVerificationInput(cyclicBody), cyclicBody), { name: "TypeError",
    message: 'ir-tir: inline cycle at $body["evidence"][0]["category"]["alternatives"][0]' });
  const shared = { kind: "choice", alternatives: [{ kind: "dynamic" }] };
  const body = emptyModuleBody();
  body.evidence = [typeEvidence(shared), typeEvidence(shared)];
  assertCompleteValue(verifyBody(emptyVerificationInput(body), body), [], "shared inline values are each visited without being mistaken for a cycle");
});


for (const holder of ["property-access", "element-access", "property", "shorthand"]) {
  test(`deferred ${holder} makes no selected-member query`, () => {
    const fixture = memberScenario(holder);
    const root = fixture.body.root.statements.nodes[0].node.expression;
    const actual = holder === "property" || holder === "shorthand" ? root.properties.nodes[0].tsonic : root.tsonic;
    const deferred = { kind: "deferred", deferred: { result: 0, invocation: { rule: "member", input: {
      context: { occurrence: { body: bodyId, node: fixture.memberNode }, origin: origin(), bindings: emptyBindings() },
      receiver: { ...typeEvidence({ kind: "dynamic" }), type: 1,
        component: { kind: "body", value: { body: bodyId, node: 3 } } },
      key: { kind: "text", value: "x" }, access: "read", origins: [],
    } } } };
    if (holder === "property" || holder === "shorthand") actual.member = deferred;
    else actual.selection = deferred;
    fixture.input.memberTableOf = () => { throw new Error("a deferred request has no selected member occurrence"); };
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    assertCompleteValue(fixture.queries, []);
    deferred.deferred.invocation.input.context.occurrence.node = 0;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("deferred-parameters", fixture.memberNode,
      "saved invocation does not retain its occurrence and complete captured rigid-parameter support")]);
  });
}

function attachActualGetter(fixture) {
  const definition = "D[M[P[api];surface];x-get]";
  const advertised = { declaration: definition, role: "advertised", signature: 1, body: null };
  const api = { declaration: definition, role: "api-signature", signature: 1, body: null };
  const foreignName = { ...header(0), origin: { module: "M[P[api];surface]", start: 0, length: 0, derived: [] },
    kind: "Identifier", text: "x-get",
    tsonic: { core: emptyCore(), role: "declaration-name", declaration: { kind: "definition", definition } } };
  fixture.input.types.signatures.push({ id: 1, declaration: definition,
    owner: { kind: "item", value: { owner: definition, node: 0 } }, composition: null, kind: "call",
    typeParameters: [], receiver: 1, parameters: [], result: 0 });
  const originalNodeOf = fixture.input.nodeOf;
  fixture.input.nodeOf = reference => reference.kind === "item" && reference.value.owner === definition && reference.value.node === 0
    ? foreignName : originalNodeOf(reference);
  const originalDeclarationOf = fixture.input.declarationOf;
  fixture.input.declarationOf = actual => actual === definition ? { scope: emptyScope(), parameterCount: 0,
    endpoints: [advertised, api] } : originalDeclarationOf(actual);
  fixture.decision.getter = api;
  fixture.decision.location = { kind: "accessor" };
  fixture.selection.getter = { signature: 1, bindings: emptyBindings() };
  fixture.table.members[0].kind = "accessor";
  fixture.table.accessors = [{ origin: fixture.decision.origins[0], getter: definition, setter: null }];
  bodyScopes(fixture.input, fixture.body).push(emptyScope());
  const source = fixture.input.source.tree.statements.nodes[0].expression.tsonic;
  if ("accessor" in source) source.accessor = available({ kind: "accessor-get", receiver: 3, arguments: [], typeArguments: [],
    candidates: { kind: "unavailable", reason: "not-provided", causes: [] }, resolvedSignature: available(1), authoredOffers: null });
}

function assignmentMemberScenario(access) {
  const fixture = memberScenario("property-access");
  fixture.input.types.terms[0] = { kind: "string" };
  fixture.input.selectedNativeFacts = nativeFactsFixture();
  const member = fixture.body.root.statements.nodes[0].node.expression;
  const sourceMember = fixture.input.source.tree.statements.nodes[0].expression;
  member.parent = 10;
  sourceMember.parent = 10;
  member.tsonic = { role: "assignment-target", selection: { kind: "decided", decision: fixture.selection },
    access: access === "write" ? { kind: "write", storage: 0 } : { kind: "read-write", storage: 0,
      read: 0, narrowing: null, evidenceIndex: null } };
  sourceMember.tsonic = { core: emptyCore(), role: "assignment-target", views: checkerViews(0),
    place: { kind: "unavailable", reason: "not-provided", causes: [] }, access, origins: sourceMember.tsonic.origins, accessor: available(null) };
  const value = { ...header(12, 10), kind: "StringLiteral", text: "assigned", tokenFlags: [],
    tsonic: { ...typedValue(), role: "value", value: "assigned" } };
  const sourceValue = { ...header(12, 10), kind: "StringLiteral", text: "assigned", tokenFlags: [],
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(), literal: { kind: "string", value: "assigned" } } };
  const operatorKind = access === "write" ? "EqualsToken" : "PlusEqualsToken";
  const operator = { ...header(11, 10), kind: operatorKind, tsonic: null };
  const sourceOperator = { ...header(11, 10), kind: operatorKind, tsonic: null };
  const calculation = access === "write" ? null : { kind: "decided", decision: { permissionScope: null,
    decision: { kind: "selected", operation: { kind: "string-operator", operator: "+" }, operands: [0, 0],
      result: 0, execution: { kind: "invocation", writesStorage: false,
        failure: fixture.input.selectedNativeFacts.allocationFailure === "abort" ? "abort" : "unwind" } } } };
  const typed = { ...header(10, 1), kind: "BinaryExpression", modifiers: null, left: member, type: null,
    operatorToken: operator, right: value, tsonic: { ...typedValue(), role: "assignment", storage: 0, calculation, selection: null } };
  const original = { ...header(10, 1), kind: "BinaryExpression", modifiers: null, left: sourceMember, type: null,
    operatorToken: sourceOperator, right: sourceValue, tsonic: { core: emptyCore(), role: "assignment", value: checkedValue(),
      target: { kind: "unavailable", reason: "not-provided", causes: [] } } };
  fixture.body.root.statements.nodes[0].node.expression = typed;
  fixture.input.source.tree.statements.nodes[0].expression = original;
  const nodeOf = fixture.input.nodeOf;
  const nodes = new Map([[10, original], [11, sourceOperator], [12, sourceValue]]);
  fixture.input.nodeOf = reference => reference.kind === "body" && reference.value.body === bodyId ||
    reference.kind === "item" && reference.value.owner === ownerId ? nodes.get(reference.value.node) ?? nodeOf(reference) : nodeOf(reference);
  return { ...fixture, member, sourceMember };
}

function attachActualSetter(fixture) {
  const definition = "D[M[P[api];surface];x-set]";
  const parameter = "D[M[P[api];surface];x-set/value]";
  const signature = fixture.input.types.signatures.length;
  const advertised = { declaration: definition, role: "advertised", signature, body: null };
  const api = { declaration: definition, role: "api-signature", signature, body: null };
  const name = { ...header(1), origin: { module: "M[P[api];surface]", start: 0, length: 0, derived: [] }, kind: "Identifier",
    text: "x-set", tsonic: { core: emptyCore(), role: "declaration-name", declaration: { kind: "definition", definition } } };
  const parameterName = { ...header(2), origin: name.origin, kind: "Identifier", text: "value",
    tsonic: { core: emptyCore(), role: "declaration-name", declaration: { kind: "definition", definition: parameter } } };
  fixture.input.types.signatures.push({ id: signature, declaration: definition,
    owner: { kind: "item", value: { owner: definition, node: 1 } }, composition: null, kind: "call", typeParameters: [],
    receiver: 1, parameters: [{ declaration: parameter, kind: "required", type: 0, passing: "by-value", initializer: null, acceptsOmission: false }], result: 0 });
  const nodeOf = fixture.input.nodeOf;
  fixture.input.nodeOf = reference => reference.kind === "item" && reference.value.node === 1 && reference.value.owner === definition
    ? name : reference.kind === "item" && reference.value.node === 2 && reference.value.owner === parameter ? parameterName : nodeOf(reference);
  const declarationOf = fixture.input.declarationOf;
  fixture.input.declarationOf = selected => selected === definition ? { scope: emptyScope(), parameterCount: 1, endpoints: [advertised, api] }
    : selected === parameter ? { scope: emptyScope(), parameterCount: 0, endpoints: [] } : declarationOf(selected);
  fixture.decision.setter = api;
  fixture.decision.location = { kind: "accessor" };
  fixture.selection.setter = { signature, bindings: emptyBindings() };
  fixture.table.accessors = [{ origin: fixture.decision.origins[0], getter: fixture.decision.getter?.declaration ?? null, setter: definition }];
  fixture.sourceMember.tsonic.accessor = available({ kind: "accessor-set", receiver: 3,
    arguments: [{ kind: "value", expression: 12 }], typeArguments: [],
    candidates: { kind: "unavailable", reason: "not-provided", causes: [] }, resolvedSignature: available(signature), authoredOffers: null });
  bodyScopes(fixture.input, fixture.body).push(emptyScope());
}

const missingAccessorProof = node => nodeViolation("accessor-activation", node,
  "an accessor must retain the actual checked access, receiver and enclosing assigned-value role");

for (const holder of ["property-access", "element-access", "property", "shorthand"]) {
  test(`inventoried accessor endpoints cannot stand in for applied Checked evidence: ${holder}`, () => {
    const fixture = memberScenario(holder);
    attachActualGetter(fixture);
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [missingAccessorProof(fixture.memberNode)]);
    fixture.selection.getter = null;
    bodyScopes(fixture.input, fixture.body).splice(-1);
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [missingAccessorProof(fixture.memberNode)]);
  });
}

for (const holder of ["property-access", "element-access", "property", "shorthand", "pattern", "construction"]) {
  test(`authentic per-instance member occurrence: ${holder}`, () => {
    const fixture = memberScenario(holder);
    const expectedQueries = fixture.facts.map(fact => ({ instance: fact.instance, occurrence: fact.occurrence }));
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    assertCompleteValue(fixture.queries, expectedQueries);
  });
  for (const mismatch of ["instance", "ordinal", "absent", "empty-table"]) {
    test(`missing authentic member association: ${holder}/${mismatch}`, () => {
      const fixture = memberScenario(holder);
      if (mismatch === "instance") fixture.facts[0].instance.bindings = { kind: "instantiated", bindings: emptyBindings() };
      if (mismatch === "ordinal") fixture.facts[0].occurrence.ordinal = 1;
      if (mismatch === "absent") fixture.facts.length = 0;
      if (mismatch === "empty-table") {
        fixture.input.types.terms.push({ kind: "intrinsic", intrinsic: "object" });
        fixture.table.receiver = 2;
        fixture.table.members = [];
        if (holder === "property-access" || holder === "element-access") {
          const actualReceiver = fixture.body.root.statements.nodes[0].node.expression.expression;
          actualReceiver.tsonic.type = 2;
          actualReceiver.tsonic.convertedType = 2;
          fixture.input.source.tree.statements.nodes[0].expression.expression.tsonic.value.views.read = available(2);
        }
      }
      assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("member-origin", fixture.memberNode,
        "member selection does not retain a real member key and its actual declared origins")]);
      assert.equal(fixture.queries.length, 1);
    });
  }
}

test("a conversion that carries a construction is refused, and its part and the node's own remain two distinct occurrences", () => {
  const fixture = memberScenario("construction", true);
  const expected = [0, 1].map(ordinal => ({ instance: { body: bodyId, bindings: { kind: "parametric" } },
    occurrence: { kind: "construction-part", node: 2, ordinal, source: { body: bodyId, node: 2 },
      destination: { root: { kind: "body", value: { body: bodyId, node: 2 } }, path: [] }, part: 0 } }));
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("conversion-operation", 2,
    "a conversion is carried out by the conversion identity, and a backed conversion by a core or library operation")]);
  assertCompleteValue(fixture.queries, expected);
});

for (const holder of ["calculation", "protocol", "disposal"]) {
  test(`actual ${holder} construction-part holders use the same canonical per-instance occurrence reader`, () => {
    const fixture = nestedPartScenario(holder);
    const expected = [{ instance: fixture.fact.instance, occurrence: fixture.fact.occurrence }];
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    assertCompleteValue(fixture.queries, expected);
  });
  test(`actual ${holder} construction-part holders cannot reuse another operation's ordinal`, () => {
    const fixture = nestedPartScenario(holder);
    fixture.fact.occurrence.ordinal = 1;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("member-origin", fixture.node.id,
      "member selection does not retain a real member key and its actual declared origins")]);
    assert.equal(fixture.queries.length, 1);
  });
}

for (const coordinate of ["source", "destination", "part"]) {
  test(`a construction member needs its complete authentic part association: ${coordinate}`, () => {
    const fixture = memberScenario("construction");
    if (coordinate === "source") fixture.facts[0].occurrence.source = { body: bodyId, node: 1 };
    if (coordinate === "destination") fixture.facts[0].occurrence.destination = {
      root: { kind: "body", value: { body: bodyId, node: 1 } }, path: [] };
    if (coordinate === "part") fixture.facts[0].occurrence.part = 1;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("member-origin", 2,
      "member selection does not retain a real member key and its actual declared origins")]);
  });
}


test("C2996 module node sites belong to the subject tree, not its conflicting publication label", () => {
  const fixture = typeAliasModuleScenario();
  fixture.module.module = "M[P[p];other]";
  fixture.input.bindingScopesOf = target => completeScopes(target.kind === "module" && target.module === "M[P[p];other]" ? [] : null);
  assertCompleteValue(verifyChapter(fixture.input, fixture.module), [nodeViolation("module-node-identity", 0,
    "module tree does not retain its actual source and publication identity")]);
  fixture.module.module = moduleId;
  fixture.input.bindingScopesOf = target => completeScopes(target.kind === "module" && target.module === moduleId ? [] : null);
  assertCompleteValue(verifyChapter(fixture.input, fixture.module), []);
});

test("C2996 another genuine module qualifies its own body subject and restored identity", () => {
  const module = "M[P[p];second]";
  const owner = "D[M[P[p];second]]";
  const identity = "B[D[M[P[p];second]];module;0]";
  const body = emptyModuleBody();
  body.body = identity;
  body.owner = owner;
  body.root.origin = { module, start: 0, length: 0, derived: [] };
  body.root.endOfFileToken.origin = { module, start: 0, length: 0, derived: [] };
  body.root.tsonic.module = module;
  body.root.tsonic.template.body = identity;
  const input = emptyVerificationInput(body);
  input.module.module = module;
  input.source.module = module;
  input.source.tree.origin = { module, start: 0, length: 0, derived: [] };
  input.source.tree.endOfFileToken.origin = { module, start: 0, length: 0, derived: [] };
  input.source.tree.tsonic.definition = owner;
  input.source.tree.tsonic.body = identity;
  input.source.items = [{ definition: owner, node: 0 }];
  input.source.bodies[0].body = identity;
  input.source.bodies[0].owner = owner;
  input.types.signatures[0].declaration = owner;
  input.types.signatures[0].owner = { kind: "body", value: { body: identity, node: 0 } };
  input.declarationOf = selected => selected === owner ? { scope: emptyScope(), parameterCount: 0, endpoints: [] } : null;
  input.nodeOf = reference => reference.kind === "body" && reference.value.body === identity ||
    reference.kind === "item" && reference.value.owner === owner ? reference.value.node === 0 ? input.source.tree :
      reference.value.node === 1 ? input.source.tree.endOfFileToken : null : null;
  assertCompleteValue(verifyBody(input, body), []);
  input.module.module = moduleId;
  assertCompleteValue(verifyBody(input, body), [{ rule: "module-node-identity",
    site: { kind: "node", module, node: 0 }, detail: [{ kind: "text",
      value: "body does not retain its module identity and canonical parametric subtree" }] }]);
  input.module.module = module;
  assertCompleteValue(verifyBody(input, body), []);
});

for (const shape of ["ordinary-field", "flags", "sparse-flags", "directive", "inline-field"]) {
  test(`F4 complete supplied syntax shape ${shape}`, () => {
    const body = emptyModuleBody();
    const input = emptyVerificationInput(body);
    if (shape === "ordinary-field") body.root.languageVariant = "JSX";
    if (shape === "flags" || shape === "sparse-flags") body.root.flags = ["Ambient"];
    if (shape === "sparse-flags") input.source.tree.flags = Array(1);
    if (shape === "directive") body.root.checkJsDirective = { enabled: true, range: { pos: 0, end: 0,
      kind: "SingleLineCommentTrivia", hasTrailingNewLine: false } };
    if (shape === "inline-field") body.root.statements = { ...body.root.statements, loc: { pos: 1, end: 0 } };
    assertCompleteValue(verifyBody(input, body), [nodeViolation("kind-children-shape", 0,
      "typed syntax does not retain the authored kind, fields and child presence")]);
    if (shape === "ordinary-field") body.root.languageVariant = "Standard";
    if (shape === "flags" || shape === "sparse-flags") body.root.flags = [];
    if (shape === "sparse-flags") input.source.tree.flags = [];
    if (shape === "directive") body.root.checkJsDirective = null;
    if (shape === "inline-field") body.root.statements = { ...body.root.statements, loc: { pos: 0, end: 0 } };
    assertCompleteValue(verifyBody(input, body), []);
  });
}


test("F4 absent authentic source body retains every complete publication cofinding", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  const original = input.source.bodies[0];
  input.source.bodies = [];
  assertCompleteValue(verifyBody(input, body), [
    bodyViolation("body-owner", "body identity and owner do not retain the actual original body"),
    bodyViolation("stable-order", "canonical template publication does not retain actual source body order"),
    bodyViolation("nested-template-identity", "published template is not the authentic body's canonical shared module subtree"),
    nodeViolation("nested-template-identity", 0, "typed template does not retain its real authored body and shared syntax identity"),
  ]);
  input.source.bodies = [original];
  assertCompleteValue(verifyBody(input, body), []);
});

for (const derived of [[{ kind: "expansion", expansion: "one" }], [{ kind: "lowering", pass: "elaborate" }]]) {
  test(`F4 equal-length ${derived[0].kind} identity retains the whole origin finding`, () => {
    const body = emptyModuleBody();
    const input = emptyVerificationInput(body);
    input.source.tree.origin.derived = derived;
    body.root.origin.derived = derived[0].kind === "expansion" ? [{ kind: "expansion", expansion: "two" }]
      : [{ kind: "lowering", pass: "front" }];
    assertCompleteValue(verifyBody(input, body), [nodeViolation("origin-range", 0,
      "typed origin or lexical range does not retain the actual source interval")]);
    body.root.origin.derived = structuredClone(derived);
    assertCompleteValue(verifyBody(input, body), []);
  });
}

for (const family of ["terms", "signatures"]) {
  test(`F4 borrowed unused ${family} hole remains a genuine complete lower-table finding`, () => {
    const body = emptyModuleBody();
    const input = emptyVerificationInput(body);
    input.types[family].length = 2;
    assertCompleteValue(verifyBody(input, body), [bodyViolation("type-closed",
      `type verifier: ${family === "terms" ? "type-reference" : "signature-reference"}`)]);
    input.types[family].length = 1;
    assertCompleteValue(verifyBody(input, body), []);
  });
}

test("F4 ITEM-qualified evidence keeps its actual source and complete BODY opposite", () => {
  const body = emptyModuleBody();
  body.evidence = [{ ...typeEvidence({ kind: "dynamic" }), component: { kind: "item", value: { owner: ownerId, node: 0 } } }];
  const input = emptyVerificationInput(body);
  assertCompleteValue(verifyBody(input, body), []);
  body.evidence[0].component = { kind: "body", value: { body: bodyId, node: 0 } };
  assertCompleteValue(verifyBody(input, body), []);
});

for (const shared of [false, true]) {
  test(`F4 shared evidence invalid occurrences retain ${shared ? "three" : "two"} complete findings`, () => {
    const fixture = deferredConversionScenario();
    const old = fixture.deferred.invocation.input.from;
    if (shared) old.type = 99;
    else fixture.deferred.invocation.input.from = { ...old, type: 99 };
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [
      nodeViolation("type-closed", 9, "typed reference does not reach a present closed type/signature graph"),
      nodeViolation("evidence-reference", 9, "type verifier: type-reference"),
      ...(shared ? [nodeViolation("evidence-reference", 9, "type verifier: type-reference")] : []),
    ]);
    old.type = 1;
    fixture.deferred.invocation.input.from = old;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  });
}

for (const endpoint of ["advertised", "api"]) {
  test(`F4 actual ${endpoint} signature declaration is independently qualified`, () => {
    const fixture = callScenario();
    const signature = fixture.types.signatures[fixture.decision[endpoint].signature];
    const completion = endpoint === "api" ? [nodeViolation("completion-endpoint", 2,
      "selected completion does not retain the actual activated body's signature and channels")] : [];
    signature.declaration = ownerId;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("call-endpoints", 2,
      "selected callable endpoints do not belong to their actual declarations and candidate"), ...completion]);
    signature.declaration = fixture.definition;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    signature.declaration = null;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), completion);
  });
}

for (const malformed of ["member-hole", "member-repeat", "accessor-hole", "accessor-repeat"]) {
  for (const receiverMismatch of [false, true]) {
    test(`F4 genuine borrowed ${malformed}, receiverMismatch=${receiverMismatch}`, () => {
      const fixture = memberScenario("property-access");
      const members = fixture.table.members;
      if (malformed === "member-hole") fixture.table.members = [, members[0]];
      if (malformed === "member-repeat") fixture.table.members = [members[0], members[0]];
      if (malformed === "accessor-hole") fixture.table.accessors = Array(1);
      if (malformed === "accessor-repeat") {
        const accessor = { origin: fixture.decision.origins[0], getter: null, setter: null };
        fixture.table.accessors = [accessor, accessor];
      }
      if (receiverMismatch) fixture.table.receiver = 0;
      assertCompleteValue(verifyBody(fixture.input, fixture.body), [
        ...(receiverMismatch ? [nodeViolation("member-origin", 2, "member inventory does not retain the actual receiver type")] : []),
        nodeViolation("member-origin", 2, "member selection does not retain a real member key and its actual declared origins"),
      ]);
      fixture.table.members = members;
      fixture.table.accessors = [];
      fixture.table.receiver = 1;
      assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    });
  }
}

test("F4 a selected getter's genuine endpoint cannot become a null decision endpoint", () => {
  const fixture = memberScenario("property-access");
  attachActualGetter(fixture);
  const actual = fixture.decision.getter;
  fixture.decision.getter = null;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    missingAccessorProof(2), nodeViolation("access-location", 2, "member location is an accessor exactly when a getter or setter is selected")]);
  fixture.decision.getter = actual;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [missingAccessorProof(2)]);
});

test("a member location is an accessor exactly when the decision selects a getter or a setter", () => {
  const data = { kind: "data", check: { kind: "required", failure: "abort" }, receiver: "by-reference" };
  const finding = nodeViolation("access-location", 2, "member location is an accessor exactly when a getter or setter is selected");
  const field = memberScenario("property-access");
  field.decision.location = data;
  assertCompleteValue(verifyBody(field.input, field.body), []);
  field.decision.location = { kind: "accessor" };
  assertCompleteValue(verifyBody(field.input, field.body), [missingAccessorProof(2), finding]);
  const accessor = memberScenario("property-access");
  attachActualGetter(accessor);
  assertCompleteValue(verifyBody(accessor.input, accessor.body), [missingAccessorProof(2)]);
  accessor.decision.location = data;
  assertCompleteValue(verifyBody(accessor.input, accessor.body), [finding,
    nodeViolation("accessor-activation", 2, "a non-accessor cannot carry a getter or setter selection")]);
});

for (const family of ["classBindings", "methodBindings", "capturedBindings", "selfBindings"]) {
  test(`F4 selected and unselected sparse ${family} have different complete public outcomes`, () => {
    const body = emptyModuleBody();
    const input = emptyVerificationInput(body);
    const bindings = emptyBindings();
    bindings[family] = Array(1);
    const other = { ...body, bindings: { kind: "instantiated", bindings } };
    input.module.bodies.push(other);
    assertCompleteValue(verifyBody(input, body), []);
    assert.throws(() => verifyBody(input, other), { name: "TypeError",
      message: `ir-tir: sparse vector at $body["bindings"]["bindings"]["${family}"][0]` });
    input.module.bodies = [body, body];
    assertCompleteValue(verifyBody(input, body), [
      bodyViolation("template-shared-once", "canonical publication contains a duplicate artifact key or does not contain the selected body exactly once"),
      bodyViolation("template-shared-once", "actual source body has more than one canonical parametric template"),
    ]);
    input.module.bodies = [body];
    assertCompleteValue(verifyBody(input, body), []);
  });
}

test("F4 a publication vector hole is DATA at the body port and a caller defect at the module port", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  input.module.bodies.length = 2;
  assertCompleteValue(verifyBody(input, body), [bodyViolation("template-shared-once",
    "canonical publication contains a duplicate artifact key or does not contain the selected body exactly once")]);
  assert.throws(() => verifyChapter(input, input.module), { name: "TypeError",
    message: 'ir-tir: sparse vector at $module["bodies"][1]' });
  input.module.bodies.length = 1;
  const actual = input.bindingScopesOf;
  input.bindingScopesOf = (target, subject, visit) => target.kind === "module" && target.module === moduleId
    ? completeScopes([]) : actual(target, subject, visit);
  assertCompleteValue(verifyBody(input, body), []);
  assertCompleteValue(verifyChapter(input, input.module), []);
});

const argumentFindings = {
  total: ["argument-total", "application dispositions are not total over the real API formals and receiver"],
  order: ["argument-parameter-order", "argument and mapping parameters do not retain formal order"],
  authored: ["authored-order-preserved", "argument transport does not retain the original authored argument sequence"],
  omission: ["omission-valid", "omission does not match the selected capability, default initializer or rest formal"],
};
for (const [name, form, mutate, expected] of [
  ["missing-final-mapping", "whole", fixture => fixture.decision.parameters.pop(), ["total"]],
  ["duplicate-formal", "whole", fixture => { fixture.decision.parameters[0].parameter = 1; }, ["total", "order"]],
  ["negative-argument", "whole", fixture => { fixture.decision.parameters[0].argument = -1; }, ["authored", "order"]],
  ["negative-zero-argument", "whole", fixture => { fixture.decision.parameters[0].argument = -0; }, ["authored", "order"]],
  ["negative-component", "whole", fixture => { fixture.decision.parameters[0].component = -1; }, ["authored", "order"]],
  ["repeated-rest-index", "values", fixture => { fixture.decision.parameters[0].arguments = [0, 0, 2]; }, ["authored", "order"]],
  ["component-past-tuple", "whole", fixture => { fixture.decision.parameters[0].component = 2; }, ["authored"]],
  ["provided-other-real-expression", "whole", fixture => { fixture.application.arguments[0].expression = 3; }, ["authored"]],
  ["rest-other-real-expression", "whole", fixture => { fixture.parts[0].expression = 3; }, ["authored"]],
  ["rest-captured-kind", "whole", fixture => { fixture.parts[0] = { kind: "value", expression: 5 }; }, ["authored"]],
  ["rest-mapping-other-source", "whole", fixture => { fixture.decision.parameters[1].arguments = [1]; }, ["authored"]],
  ["rest-repeated-whole-part", "whole", fixture => { fixture.parts.push(fixture.parts[0]); }, ["authored"]],
  ["required-mapped-omitted", "whole", fixture => {
    fixture.decision.parameters[0] = { kind: "omitted", parameter: 0, type: 2 };
  }, ["total", "omission"]],
  ["rest-mapped-omitted", "whole", fixture => {
    fixture.decision.parameters[1] = { kind: "omitted", parameter: 1, type: 4 };
  }, ["total", "omission"]],
  ["optional-mapped-rest", "optional", fixture => {
    fixture.decision.parameters[0] = { kind: "rest", parameter: 0, arguments: [], passing: "by-value" };
  }, ["omission"]],
  ["actual-receiver-unretained", "whole", fixture => { fixture.input.types.signatures[1].receiver = 0; }, ["total"]],
  ["default-formal-now-required", "default", fixture => {
    fixture.parameters[0].kind = "required";
    fixture.parameters[0].initializer = null;
  }, ["omission"]],
  ["default-other-real-body", "default", fixture => { fixture.decision.parameters[0].initializer = bodyId; }, ["omission"]],
]) {
  test(`F4 entire transport/formal vector ${name}`, () => {
    const fixture = argumentScenario(form);
    mutate(fixture);
    assertCompleteValue(verifyBody(fixture.input, fixture.body), expected.map(key =>
      nodeViolation(argumentFindings[key][0], 2, argumentFindings[key][1])));
    const valid = argumentScenario(form);
    assertCompleteValue(verifyBody(valid.input, valid.body), []);
  });
}

test("F4 required void omission consumes the actual selected capability without changing syntax or inventing an argument", () => {
  const fixture = argumentScenario("optional");
  const type = fixture.input.types.terms.length;
  fixture.input.types.terms.push({ kind: "intrinsic", intrinsic: "void" });
  fixture.parameters[0].kind = "required";
  fixture.parameters[0].type = type;
  fixture.decision.parameters[0].type = type;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  fixture.parameters[0].acceptsOmission = false;
  assertCompleteValue(verifyBody(fixture.input, fixture.body),
    [nodeViolation(argumentFindings.omission[0], 2, argumentFindings.omission[1])]);
});

for (const form of ["optional", "default"]) {
  test(`F4 ${form} omission retains the actual selected capability in both mapping and value transport`, () => {
    const fixture = argumentScenario(form);
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    fixture.parameters[0].acceptsOmission = false;
    assertCompleteValue(verifyBody(fixture.input, fixture.body),
      [nodeViolation(argumentFindings.omission[0], 2, argumentFindings.omission[1])]);
    fixture.parameters[0].acceptsOmission = true;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  });
}

for (const [position, role] of [[1, "this"], [0, "rest"]]) {
  test(`F4 actual two-formal ${role} cannot occupy position ${position}`, () => {
    const fixture = twoParameterScenario();
    const body = fixture.functionTemplate;
    const input = fixture.inputFor(body);
    body.params[position].tsonic.role = role;
    assertCompleteValue(verifyBody(input, body), [
      bodyViolation("parameter-order", "parameter records do not retain the actual declared formal order", fixture.functionBody),
      nodeViolation("parameter-order", body.params[position].id, "parameter occurrence does not retain its actual declared formal and local association"),
    ]);
    body.params[position].tsonic.role = "required";
    assertCompleteValue(verifyBody(input, body), []);
  });
}

for (const field of ["name", "capturedFrom", "capture-role"]) {
  test(`F4 actual local metadata ${field} keeps its entire independent vector`, () => {
    const fixture = genericFunctionScenario();
    const body = fixture.functionTemplate;
    const input = fixture.inputFor(body);
    if (field === "name") body.locals[0].name = "other";
    if (field === "capturedFrom") body.locals[0].capturedFrom = { body: fixture.functionBody, local: 0 };
    if (field === "capture-role") body.locals[0].role = "capture";
    const binding = bodyViolation("binding-storage", "local storage is not associated with its real original binding", fixture.functionBody);
    const capture = bodyViolation("capture-qualified", "captured local does not retain its actual qualified outer binding", fixture.functionBody);
    assertCompleteValue(verifyBody(input, body), field === "name" ? [binding] : field === "capturedFrom" ? [capture] :
      [binding, capture, bodyViolation("local-storage", "parameter storage does not retain its real local slot", fixture.functionBody)]);
    body.locals[0].name = "v";
    body.locals[0].capturedFrom = null;
    body.locals[0].role = "parameter";
    assertCompleteValue(verifyBody(input, body), []);
  });
}

test("F4 a genuine additional local is not an authored binding inventory", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  body.locals = [{ id: 0, declaration: { kind: "body", value: { body: bodyId, node: 0 } }, name: "v", role: "binding",
    storage: 0, capturedFrom: null, mutable: true }];
  assertCompleteValue(verifyBody(input, body), [bodyViolation("binding-storage",
    "local inventory does not retain the actual source binding inventory")]);
  body.locals = [];
  assertCompleteValue(verifyBody(input, body), []);
});

test("F4 nested inventory multiplicity retains genuine source order", () => {
  const fixture = genericFunctionScenario();
  fixture.outer.nestedBodies.push(fixture.functionBody);
  assertCompleteValue(verifyBody(fixture.inputFor(fixture.outer), fixture.outer), [bodyViolation("stable-order",
    "capture and nested-body inventories do not retain actual source order")]);
  fixture.outer.nestedBodies.pop();
  assertCompleteValue(verifyBody(fixture.inputFor(fixture.outer), fixture.outer), []);
});

test("a conversion states its embedding once; whether it requires a check and how its operation executes are separate events", () => {
  const component = { root: { kind: "body", value: { body: bodyId, node: 2 } }, path: [] };
  const proof = { steps: [{ from: component, to: component, rule: "numeric", premises: [] }], conclusion: 0 };
  const embedding = check => ({ kind: "conversion", conversion: "numeric", proof, check });
  const none = { kind: "none" };
  const unwinding = { kind: "required", failure: "unwind" };
  const pure = { kind: "pure" };
  const failing = failure => ({ kind: "invocation", writesStorage: false, failure });
  const identityConversion = (stated, execution) => ({ permissionScope: null, decision: { kind: "selected",
    operation: { kind: "conversion", embedding: stated, from: 1, to: 2 }, operands: [1], result: 2, execution } });
  const backing = (kind, execution) => ({ permissionScope: null, decision: { kind: "selected",
    operation: { kind, declaration: ownerId, bindings: emptyBindings() }, operands: [1], result: 2, execution } });
  const verified = (conversion, expected, label, scopes = 0) => {
    const stated = conversion.kind === "backed-convert" ? conversion.embedding : conversion.operation.decision.operation.embedding;
    const fixture = stated?.check?.kind === "required" ? integerConversionScenario("int16", stated.check.failure) : integerConversionScenario();
    fixture.typed.tsonic.conversion = conversion;
    for (let added = 0; added < scopes; added += 1) bodyScopes(fixture.input, fixture.body).push(emptyScope());
    assertCompleteValue(verifyBody(fixture.input, fixture.body), expected, label);
  };
  const convert = (check, execution) => ({ kind: "convert", role: "return", operation: identityConversion(embedding(check), execution) });
  verified(convert(unwinding, pure), [], "an explicit precheck followed by a pure continuation");
  const nonNative = nodeViolation("operation-type", 2, "A numeric embedding requires its actual integer domains and selected range check.");
  verified(convert(none, failing("abort")), [nonNative], "native widening is not a process-ending invocation");
  verified(convert(unwinding, failing("abort")), [nonNative], "native narrowing cannot add a process-ending operation after its check");
  verified(convert(unwinding, failing("unwind")), [nonNative], "the native range check is not a second unwinding operation");
  verified(convert({ kind: "required", failure: "abort" }, failing("none")), [nonNative], "the numeric continuation is not an invocation");
  verified(convert(none, pure), [], "an unchecked pure conversion");
  // A conversion carried out by a core or library operation: the embedding stands beside the operation, once.
  for (const kind of ["core", "library"]) for (const check of [none, unwinding]) for (const execution of [pure, failing("unwind"), failing("abort")])
    verified({ kind: "backed-convert", role: "return", embedding: embedding(check), operation: backing(kind, execution) }, [],
      `a ${kind}-backed conversion, check ${check.kind}, execution ${execution.kind}`, 1);
  // The arm decides which operation may carry the conversion out.
  const refused = nodeViolation("conversion-operation", 2,
    "a conversion is carried out by the conversion identity, and a backed conversion by a core or library operation");
  verified({ kind: "convert", role: "return", operation: backing("core", pure) }, [refused], "a convert arm with a core operation", 1);
  verified({ kind: "convert", role: "return", operation: backing("library", pure) }, [refused], "a convert arm with a library operation", 1);
  verified({ kind: "backed-convert", role: "return", embedding: embedding(none), operation: identityConversion(embedding(none), pure) }, [refused],
    "a backed arm whose operation is the conversion identity states the embedding twice");
  const discarding = { permissionScope: null, decision: { kind: "selected", operation: { kind: "discard" }, operands: [1], result: 2, execution: pure } };
  verified({ kind: "convert", role: "return", operation: discarding }, [refused], "a convert arm with an operation that converts nothing");
  // A carried-out conversion embeds by a conversion: an identity embedding needs no operation, a refused one is not carried
  // out (R1 O-1, the structural part; whether the conversion is the right one is Validate's embedding-replay).
  const carried = nodeViolation("conversion-carried", 2, "a carried-out conversion states a conversion embedding");
  const refusedEmbedding = { kind: "refused", reason: "lossy-numeric" };
  for (const [stated, label] of [[{ kind: "identity" }, "identity"], [refusedEmbedding, "refused"]]) {
    verified({ kind: "convert", role: "return", operation: identityConversion(stated, pure) }, [carried], `a convert arm whose embedding is ${label}`);
    for (const kind of ["core", "library"])
      verified({ kind: "backed-convert", role: "return", embedding: stated, operation: backing(kind, pure) }, [carried],
        `a ${kind}-backed arm whose embedding is ${label}`, 1);
  }
  verified({ kind: "backed-convert", role: "return", embedding: embedding(none), operation: discarding }, [refused],
    "a backed arm with an operation that is neither core nor library");
});

for (const endpoint of ["from", "to"]) {
  test(`F4 explicit conversion ${endpoint} retains both endpoint and operation cofindings`, () => {
    const fixture = integerConversionScenario();
    const operation = { permissionScope: null, decision: { kind: "selected", operation: {
      kind: "conversion", embedding: carriedEmbedding, from: 1, to: 2 }, operands: [1], result: 2, execution: { kind: "pure" } } };
    fixture.typed.tsonic.conversion = { kind: "convert", role: "return", operation };
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    operation.decision.operation[endpoint] = 0;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [
      nodeViolation(endpoint === "from" ? "conversion-source" : "conversion-destination", 2,
        endpoint === "from" ? "conversion does not retain its value source endpoint" : "conversion does not retain its destination endpoint"),
      nodeViolation("operation-type", 2, "conversion operation does not retain its explicit operand and result endpoints"),
      nodeViolation("operation-type", 2, "A numeric embedding requires its actual integer domains and selected range check."),
    ]);
    operation.decision.operation[endpoint] = endpoint === "from" ? 1 : 2;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  });
}

for (const kind of ["DeleteExpression", "TypeOfExpression", "VoidExpression"]) {
  test(`F4 actual ${kind} operand transport has its complete null/opposite vector`, () => {
    const fixture = operationScenario();
    fixture.typed.kind = kind;
    fixture.typed.expression = fixture.operand;
    delete fixture.typed.operator;
    delete fixture.typed.operand;
    delete fixture.typed.tsonic.role;
    fixture.checked.kind = kind;
    fixture.checked.expression = fixture.checked.operand;
    delete fixture.checked.operator;
    delete fixture.checked.operand;
    delete fixture.checked.tsonic.role;
    if (kind === "VoidExpression") {
      const absence = fixture.input.types.terms.length;
      fixture.input.types.terms.push({ kind: "intrinsic", intrinsic: "absence" });
      fixture.typed.tsonic.type = fixture.typed.tsonic.convertedType = absence;
      fixture.checked.tsonic = { core: emptyCore(), ...checkedValue(absence) };
      fixture.operation.decision.operation = { kind: "discard" };
      fixture.operation.decision.result = absence;
    }
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    fixture.operation.decision.operands = [];
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("operation-type", 2,
      "selected operation does not retain the authored operand count and value endpoints")]);
    fixture.operation.decision.operands = [1];
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  });
}

for (const [disposition, storage] of [["left", "boolean"], ["right", "null"], ["dynamic", "boolean | null"]]) {
  test(`F4 actual QuestionQuestionToken/${disposition} demand endpoints retain complete outcomes`, async () => {
    const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
    const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
    const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
    const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
    const input = analysisInput(await loadFrontFixture(), "sdk-minimal",
      `export function pick(value: ${storage}, other: boolean): boolean { return value ?? other; }`, ["pick"]);
    const checked = captureSourceBarrier(input);
    assert.equal(checked.kind, "ok");
    const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
    const reader = typed.value.verifierOf(input.snapshot.entryPoint);
    const body = reader.bodyOf({ body: reader.source.tree.statements.nodes[0].tsonic.body, bindings: { kind: "parametric" } });
    const expression = body.root.statements.nodes[0].expression;
    const selection = expression.tsonic.selection;
    const offered = expression.right.tsonic;
    const demand = offered.demand;
    assert.deepEqual(selection, { kind: "coalesce", control: expression.left.id, right: expression.right.id, disposition });
    assert.deepEqual(demand, disposition === "right" ? { kind: "always" } : disposition === "left"
      ? { kind: "never", control: expression.left.id } : { kind: "selected", control: expression.left.id, when: "absent" });
    const verify = () => product.verifyTir(reader, tirReadyReadAdmission(createAccount(input.limits.dataflow)))(body).violations
      .map(row => [row.rule, row.site.node]);
    assert.deepEqual(verify(), []);
    offered.demand = disposition === "right" ? { kind: "never", control: expression.left.id } : { kind: "always" };
    assert.deepEqual(verify(), [["controlled-demand", expression.right.id]]);
    offered.demand = demand;
    selection.control = expression.right.id;
    assert.ok(verify().some(([rule, node]) => rule === "controlled-demand" && node === expression.id));
    selection.control = expression.left.id;
    selection.disposition = disposition === "left" ? "right" : "left";
    assert.ok(verify().some(([rule, node]) => rule === "operation-type" && node === expression.id));
  });
}

for (const [token, kind] of [["BarBarToken", "or"],
  ["BarBarEqualsToken", "or"], ["QuestionQuestionEqualsToken", "coalesce"]]) {
  for (const disposition of ["left", "right", "dynamic"]) {
    test(`F4 actual ${token}/${disposition} demand endpoints retain complete outcomes`, () => {
      const fixture = binaryScenario(token.endsWith("EqualsToken") ? "assignment" : "short-circuit", token);
      const selection = { kind, control: 3, right: 5, disposition };
      fixture.typed.tsonic.selection = selection;
      const when = kind === "or" ? "false" : "absent";
      fixture.typed.right.tsonic.demand = disposition === "right" ? { kind: "always" } : disposition === "left"
        ? { kind: "never", control: 3 } : { kind: "selected", control: 3, when };
      assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
      fixture.typed.right.tsonic.demand = { kind: "always" };
      if (disposition !== "right") assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("controlled-demand", 5,
        "controlled branch does not retain its selected or never-evaluated demand")]);
      selection.control = 5;
      assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("controlled-demand", 2,
        "selection does not retain its authored control and branch endpoints")]);
    });
  }
}

for (const family of ["classBindings", "methodBindings", "capturedBindings"]) {
  for (const mode of ["rigid", "bound"]) {
    test(`F4 unselected canonical publication key includes ${family}/${mode}`, () => {
      const body = emptyModuleBody();
      const input = emptyVerificationInput(body);
      const bindings = emptyBindings();
      bindings[family] = [{ kind: mode, parameter: typeParameterDeclaration(ownerId, 0), ...(mode === "bound" ? { type: 0 } : {}) }];
      const other = { ...body, bindings: { kind: "instantiated", bindings } };
      input.module.bodies.push(other);
      assertCompleteValue(verifyBody(input, body), []);
      input.module.bodies.push(other);
      assertCompleteValue(verifyBody(input, body), [bodyViolation("template-shared-once",
        "canonical publication contains a duplicate artifact key or does not contain the selected body exactly once")]);
      input.module.bodies.pop();
      const different = emptyBindings();
      different[family] = [{ kind: mode === "rigid" ? "bound" : "rigid", parameter: typeParameterDeclaration(ownerId, 0),
        ...(mode === "rigid" ? { type: 0 } : {}) }];
      input.module.bodies.push({ ...body, bindings: { kind: "instantiated", bindings: different } });
      assertCompleteValue(verifyBody(input, body), []);
    });
  }
}

test("F4 self rigid and bound publication keys stay distinct and duplicates remain complete", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  const rigid = { ...body, bindings: { kind: "instantiated", bindings: { ...emptyBindings(),
    selfBindings: [{ kind: "rigid", owner: ownerId }] } } };
  const bound = { ...body, bindings: { kind: "instantiated", bindings: { ...emptyBindings(),
    selfBindings: [{ kind: "bound", owner: ownerId, type: 0 }] } } };
  input.module.bodies.push(rigid, bound);
  assertCompleteValue(verifyBody(input, body), []);
  for (const duplicate of [rigid, bound]) {
    input.module.bodies.push(duplicate);
    assertCompleteValue(verifyBody(input, body), [bodyViolation("template-shared-once",
      "canonical publication contains a duplicate artifact key or does not contain the selected body exactly once")]);
    input.module.bodies.pop();
  }
});

test("F4 protocol core and genuine callee retain the same real declaration endpoint", () => {
  const fixture = argumentScenario("empty");
  const spread = fixture.call.arguments.nodes[0];
  const callee = fixture.application.callee;
  const operation = { permissionScope: null, decision: { kind: "selected", operation: {
    kind: "core", declaration: fixture.definition, bindings: emptyBindings() }, operands: [], result: 0, execution: { kind: "pure" } } };
  spread.tsonic.protocol.decision.steps = [{ role: "next", operation, callee }];
  replaceScopeInventory(fixture.input, Array.from({ length: 7 }, emptyScope));
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  operation.decision.operation.declaration = ownerId;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("protocol-total", 4,
    "protocol step operation and callee do not retain the same selected endpoint and result")]);
  operation.decision.operation.declaration = fixture.definition;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("F4 different actual child kinds retain both parent and child shape findings", () => {
  const checked = { ...header(2, 1), kind: "NumericLiteral", text: "1", tokenFlags: [],
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(),
      literal: { kind: "number", token: "1", value: { numerator: 1n, denominator: 1n, negativeZero: false } } } };
  const typed = { ...header(2, 1), kind: "StringLiteral", text: "one", tokenFlags: [],
    tsonic: { ...typedValue(), role: "value", value: "one" } };
  const fixture = expressionScenario(checked, typed, [], 3, []);
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    nodeViolation("kind-children-shape", 1, "typed syntax does not retain the authored kind, fields and child presence"),
    nodeViolation("kind-children-shape", 2, "typed syntax does not retain the authored kind, fields and child presence"),
  ]);
  const matching = { ...header(2, 1), kind: "NumericLiteral", text: "1", tokenFlags: [],
    tsonic: { ...typedValue(), role: "value", value: { numerator: 1n, denominator: 1n, negativeZero: false } } };
  const opposite = expressionScenario(checked, matching, [], 3, []);
  assertCompleteValue(verifyBody(opposite.input, opposite.body), []);
});

test("F4 a genuinely inserted authored child retains the displaced EOF and all source cofindings", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  body.root.statements.nodes.push(readyStatement({ ...header(2, 0), kind: "EmptyStatement", tsonic: null }));
  assertCompleteValue(verifyBody(input, body), [
    nodeViolation("kind-children-shape", 0, "typed syntax does not retain the authored kind, fields and child presence"),
    nodeViolation("no-inserted-nodes", 1, "typed syntax adds an authored child position"),
    nodeViolation("authored-node-ids-preserved", 2, "typed node identity differs from the actual authored node at this position"),
    nodeViolation("no-inserted-nodes", 2, "typed syntax includes a node not present in the actual source arena"),
    nodeViolation("kind-children-shape", 2, "typed syntax does not retain the authored kind, fields and child presence"),
    nodeViolation("node-in-body-range", 2, "typed syntax contains a real or invented node outside its actual original body subtree"),
    nodeViolation("node-reference", 2, "node identity does not name an actual node in its module arena"),
  ]);
  body.root.statements.nodes = [];
  assertCompleteValue(verifyBody(input, body), []);
});

test("F4 changing only the supplied root identity retains every root and subtree cofinding", () => {
  const body = emptyModuleBody();
  const input = emptyVerificationInput(body);
  body.root.id = 5;
  assertCompleteValue(verifyBody(input, body), [
    nodeViolation("authored-node-ids-preserved", 5, "typed node identity differs from the actual authored node at this position"),
    nodeViolation("no-inserted-nodes", 5, "typed syntax includes a node not present in the actual source arena"),
    nodeViolation("node-in-body-range", 5, "typed body root does not retain the actual original body subtree"),
    nodeViolation("node-in-body-range", 5, "typed syntax contains a real or invented node outside its actual original body subtree"),
    bodyViolation("nested-template-identity", "published template is not the authentic body's canonical shared module subtree"),
    nodeViolation("nested-template-identity", 5, "typed template does not retain its real authored body and shared syntax identity"),
    nodeViolation("node-reference", 5, "node identity does not name an actual node in its module arena"),
  ]);
  body.root.id = 0;
  assertCompleteValue(verifyBody(input, body), []);
});

test("F4 ITEM-qualified binding declarations compare actual owner and node coordinates", () => {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  const input = fixture.inputFor(body);
  const actual = { kind: "item", value: { owner: fixture.valueDefinition, node: fixture.nodes.parameter } };
  body.locals[0].declaration = actual;
  fixture.originalFunction.locals[0].declaration = actual;
  assertCompleteValue(verifyBody(input, body), []);
  body.locals[0].declaration = { kind: "item", value: { owner: fixture.valueDefinition, node: fixture.nodes.parameterName } };
  assertCompleteValue(verifyBody(input, body), [bodyViolation("binding-storage",
    "local storage is not associated with its real original binding", fixture.functionBody)]);
  body.locals[0].declaration = actual;
  assertCompleteValue(verifyBody(input, body), []);
});

for (const family of ["classParameters", "methodParameters", "capturedParameters", "selfOwners"]) {
  test(`F4 complete genuine declaration scope mismatch in ${family}`, () => {
    const fixture = genericFunctionScenario();
    const body = fixture.functionTemplate;
    const input = fixture.inputFor(body);
    const scopes = [...bodyScopes(input, body)];
    const actual = { ...fixture.scope, [family]: family === "selfOwners" ? [ownerId]
      : [family === "methodParameters" ? typeParameterDeclaration(fixture.definition, 1) : fixture.typeDefinition] };
    replaceScopeInventory(input, [actual, ...scopes.slice(1)]);
    assertCompleteValue(verifyBody(input, body), [
      bodyViolation("binding-vector-complete", "binding environment does not retain its genuine declaration scope", fixture.functionBody),
      bodyViolation("binding-vector-complete", "type verifier: binding-vector-complete", fixture.functionBody),
    ]);
    replaceScopeInventory(input, scopes);
    assertCompleteValue(verifyBody(input, body), []);
  });
}

test("F4 distinct real self owners retain all metadata and lower-order cofindings", () => {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  fixture.scope.selfOwners.push(ownerId);
  body.lexicalBindings.selfBindings.push({ kind: "rigid", owner: ownerId });
  body.root.tsonic.callable.template.lexicalBindings.selfBindings.push({ kind: "rigid", owner: ownerId });
  const input = fixture.inputFor(body);
  const scopes = [...bodyScopes(input, body)];
  assertCompleteValue(verifyBody(input, body), []);
  replaceScopeInventory(input, [{ ...fixture.scope, selfOwners: [fixture.definition] }, ...scopes.slice(1)]);
  assertCompleteValue(verifyBody(input, body), [
    bodyViolation("binding-vector-complete", "binding environment does not retain its genuine declaration scope", fixture.functionBody),
    bodyViolation("binding-vector-complete", "type verifier: self-owner", fixture.functionBody),
    bodyViolation("binding-vector-complete", "type verifier: self-binding-order", fixture.functionBody),
  ]);
  replaceScopeInventory(input, scopes);
  assertCompleteValue(verifyBody(input, body), []);
});

test("F4 a present actual candidate list cannot disappear from its source inventory", () => {
  const fixture = callScenario();
  const candidates = fixture.input.source.bodies[0].candidateLists;
  fixture.input.source.bodies[0].candidateLists = [];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("call-endpoints", 2,
    "selected application names a missing actual candidate inventory")]);
  fixture.input.source.bodies[0].candidateLists = candidates;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("F4 a real outside-body source node provides no disposal capture for this using occurrence", () => {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  const definition = "D[M[P[p];m];Outside]";
  const sourceType = { ...header(202, 200), kind: "StringKeyword", tsonic: { core: emptyCore(), type: available(2), referencedDefinitions: [] } };
  const sourceName = { ...header(201, 200), kind: "Identifier", text: "Outside", tsonic: { core: emptyCore(),
    role: "declaration-name", declaration: { kind: "definition", definition } } };
  const sourceAlias = { ...header(200, 0), kind: "TypeAliasDeclaration", modifiers: null, name: sourceName,
    typeParameters: null, type: sourceType, tsonic: { core: emptyCore(), parent: ownerId, attributes: [],
      memory: available(null), definition, parameters: [], type: available(2) } };
  const sourceList = { ...header(101, 100), kind: "VariableDeclarationList", declarations: nodeList(),
    tsonic: { core: emptyCore(), disposal: [] } };
  const list = { ...header(101, 100), kind: "VariableDeclarationList", declarations: nodeList(),
    tsonic: { role: "using", asynchronous: false, protocols: [{ kind: "decided", decision: { kind: "dispose",
      asynchronous: false, steps: [], value: 0, completion: 0, sent: 0, thrown: 0 } }] } };
  const sourceStatement = { ...header(100, fixture.nodes.block), kind: "VariableStatement", modifiers: null,
    declarationList: sourceList, tsonic: null };
  const statement = { ...header(100, fixture.nodes.block), kind: "VariableStatement", modifiers: null,
    declarationList: list, tsonic: null };
  body.root.body.statements.nodes.unshift(statement);
  fixture.checkedFunction.body.statements.nodes.unshift(sourceStatement);
  const input = fixture.inputFor(body);
  input.source.tree.statements.nodes.push(sourceAlias);
  input.source.items.push({ definition, node: 200 });
  fixture.declarations.set(definition, { scope: emptyScope(), parameterCount: 0, endpoints: [] });
  for (const node of [sourceStatement, sourceList]) fixture.functionNodes.set(node.id, node);
  for (const node of [sourceAlias, sourceName, sourceType]) fixture.outerNodes.set(node.id, node);
  list.id = 200;
  assertCompleteValue(verifyBody(input, body), [
    nodeViolation("authored-node-ids-preserved", 200, "typed node identity differs from the actual authored node at this position"),
    nodeViolation("node-in-body-range", 200, "typed syntax contains a real or invented node outside its actual original body subtree"),
  ]);
  list.id = 101;
  assertCompleteValue(verifyBody(input, body), []);
  list.id = 999;
  assertCompleteValue(verifyBody(input, body), [
    nodeViolation("authored-node-ids-preserved", 999, "typed node identity differs from the actual authored node at this position"),
    nodeViolation("no-inserted-nodes", 999, "typed syntax includes a node not present in the actual source arena"),
    nodeViolation("node-in-body-range", 999, "typed syntax contains a real or invented node outside its actual original body subtree"),
    nodeViolation("node-reference", 999, "node identity does not name an actual node in its module arena"),
  ]);
  list.id = fixture.nodes.end;
  assertCompleteValue(verifyBody(input, body), [
    nodeViolation("module-node-identity", fixture.nodes.end, "chapter has conflicting authored occurrences"),
    nodeViolation("authored-node-ids-preserved", fixture.nodes.end, "typed node identity differs from the actual authored node at this position"),
    nodeViolation("node-in-body-range", fixture.nodes.end, "typed syntax contains a real or invented node outside its actual original body subtree"),
  ]);
  list.id = 101;
  assertCompleteValue(verifyBody(input, body), []);
});

for (const access of ["write", "read-write"]) {
  for (const mismatch of ["decision-endpoint", "missing-setter", "table-endpoint", "getter-role"]) {
    test(`F4 ${access} accessor ${mismatch} cannot manufacture an applied role from inventoried endpoints`, () => {
      const fixture = assignmentMemberScenario(access);
      const sourceStatement = fixture.input.source.tree.statements.nodes[0];
      const assignment = sourceStatement.expression;
      sourceStatement.expression = fixture.sourceMember;
      attachActualGetter(fixture);
      sourceStatement.expression = assignment;
      const actualGetter = fixture.selection.getter;
      const actualGetterEndpoint = fixture.decision.getter;
      if (access === "write") {
        fixture.selection.getter = null;
        fixture.decision.getter = null;
        replaceScopeInventory(fixture.input, Array.from({ length: 3 }, emptyScope));
      }
      attachActualSetter(fixture);
      assertCompleteValue(verifyBody(fixture.input, fixture.body), [missingAccessorProof(2)]);
      const setter = fixture.selection.setter;
      const getter = fixture.selection.getter;
      const endpoint = fixture.decision.setter;
      const tableSetter = fixture.table.accessors[0].setter;
      if (mismatch === "decision-endpoint") fixture.decision.setter = { ...endpoint, signature: 0 };
      if (mismatch === "missing-setter") fixture.selection.setter = null;
      if (mismatch === "table-endpoint") fixture.table.accessors[0].setter = ownerId;
      if (mismatch === "getter-role") {
        if (access === "read-write") fixture.selection.getter = null;
        else {
          fixture.selection.getter = actualGetter;
          fixture.decision.getter = actualGetterEndpoint;
          fixture.table.accessors[0].getter = actualGetterEndpoint.declaration;
        }
      }
      replaceScopeInventory(fixture.input, Array.from({ length: 3 + (fixture.selection.getter === null ? 0 : 1) +
        (fixture.selection.setter === null ? 0 : 1) }, emptyScope));
      assertCompleteValue(verifyBody(fixture.input, fixture.body), [missingAccessorProof(2)]);
      fixture.selection.setter = setter;
      fixture.selection.getter = getter;
      fixture.decision.setter = endpoint;
      if (access === "write") fixture.decision.getter = null;
      fixture.table.accessors[0].setter = tableSetter;
      replaceScopeInventory(fixture.input, Array.from({ length: access === "write" ? 4 : 5 }, emptyScope));
      assertCompleteValue(verifyBody(fixture.input, fixture.body), [missingAccessorProof(2)]);
    });
  }
}

test("F4 a genuine namespace definition owns its authentic nested Block template", () => {
  const body = emptyModuleBody();
  const definition = "D[M[P[p];m];space]";
  const nestedId = "B[D[M[P[p];m];space];module;0]";
  const block = { ...header(3, 2), kind: "Block", statements: nodeList(), multiLine: false, tsonic: null };
  const sourceBlock = { ...header(3, 2), kind: "Block", statements: nodeList(), multiLine: false, tsonic: null };
  const moduleBlock = { ...header(2, 1), kind: "ModuleBlock", statements: nodeList([block]), tsonic: null };
  const sourceModuleBlock = { ...header(2, 1), kind: "ModuleBlock", statements: nodeList([sourceBlock]), tsonic: null };
  const name = { ...header(4, 1), kind: "Identifier", text: "space", tsonic: { role: "declaration-name",
    declaration: { kind: "definition", definition }, storage: null } };
  const sourceName = { ...header(4, 1), kind: "Identifier", text: "space", tsonic: { core: emptyCore(), role: "declaration-name",
    declaration: { kind: "definition", definition } } };
  const template = { body: nestedId, lexicalBindings: emptyBindings(), dependence: "parametric" };
  const namespace = { ...header(1, 0), kind: "ModuleDeclaration", modifiers: null, asteriskToken: null, body: moduleBlock,
    keyword: "NamespaceKeyword", name, tsonic: { definition, type: 0, template } };
  const sourceNamespace = { ...header(1, 0), kind: "ModuleDeclaration", modifiers: null, asteriskToken: null, body: sourceModuleBlock,
    keyword: "NamespaceKeyword", name: sourceName, tsonic: { core: emptyCore(), parent: ownerId, attributes: [],
      memory: available(null), definition, members: [] } };
  const end = { ...header(5, 0), kind: "EndOfFile", tsonic: null };
  const sourceEnd = { ...header(5, 0), kind: "EndOfFile", tsonic: null };
  body.root.statements = nodeList([readyStatement(namespace)]);
  body.root.endOfFileToken = end;
  body.nestedBodies = [nestedId];
  const nested = { ...emptyModuleBody(), body: nestedId, owner: definition, root: block, signature: 1 };
  const input = emptyVerificationInput(body, [], 3);
  input.source.tree.statements = nodeList([sourceNamespace]);
  input.source.tree.endOfFileToken = sourceEnd;
  input.source.items.push({ definition, node: 1 });
  input.source.bodies[0].nestedBodies = [nestedId];
  input.source.bodies.push({ body: nestedId, owner: definition, root: sourceBlock, params: [], locals: [], captures: [], scopes: [],
    reachesEnd: null, suspension: null, candidateLists: [], nestedBodies: [] });
  input.module.bodies.push(nested);
  input.types.signatures.push({ id: 1, declaration: definition, owner: { kind: "body", value: { body: nestedId, node: 3 } },
    composition: null, kind: "call", typeParameters: [], receiver: null, parameters: [], result: 0 });
  const declarationOf = input.declarationOf;
  input.declarationOf = selected => selected === definition ? { scope: emptyScope(), parameterCount: 0, endpoints: [] } : declarationOf(selected);
  const nodes = new Map([input.source.tree, sourceNamespace, sourceModuleBlock, sourceBlock, sourceName, sourceEnd].map(node => [node.id, node]));
  input.nodeOf = reference => reference.kind === "body" ? reference.value.body === bodyId ? nodes.get(reference.value.node) ?? null
    : reference.value.body === nestedId && reference.value.node === 3 ? sourceBlock : null
    : reference.value.owner === ownerId || reference.value.owner === definition ? nodes.get(reference.value.node) ?? null : null;
  assertCompleteValue(verifyBody(input, body), []);
  template.body = bodyId;
  assertCompleteValue(verifyBody(input, body), [nodeViolation("nested-template-identity", 1,
    "typed template does not retain its real authored body and shared syntax identity")]);
  template.body = nestedId;
  assertCompleteValue(verifyBody(input, body), []);
});

for (const kind of ["FunctionExpression", "ArrowFunction"]) {
  for (const count of [0, 1, 2]) {
    test(`F4 genuine ${kind} own-template captures count=${count} retain the full ordered opposite`, () => {
      const fixture = genericFunctionScenario();
      const body = fixture.functionTemplate;
      const foreignBody = "B[D[M[P[foreign];source];outer];function;0]";
      const foreignLocals = Array.from({ length: 2 }, (_, id) => ({ id, declaration: { kind: "body", value: { body: foreignBody, node: id } },
        name: `outer${id}`, role: "binding", storage: 0, capturedFrom: null, mutable: true }));
      const captures = foreignLocals.slice(0, count).map(local => ({ body: foreignBody, local: local.id }));
      fixture.originalFunction.captures = captures;
      fixture.checkedFunction.tsonic.captures = captures;
      for (const published of [fixture.functionTemplate, ...fixture.instances]) {
        published.captures = bodyRows(captures);
        published.root.tsonic.closure = closureDecisionOf(4, captures);
        if (kind === "ArrowFunction") {
          published.root.kind = kind;
          delete published.root.name;
          published.root.equalsGreaterThanToken = { ...header(11, 2), kind: "EqualsGreaterThanToken", tsonic: null };
        }
      }
      if (kind === "ArrowFunction") {
        fixture.checkedFunction.kind = kind;
        delete fixture.checkedFunction.name;
        fixture.checkedFunction.equalsGreaterThanToken = { ...header(11, 2), kind: "EqualsGreaterThanToken", tsonic: null };
        fixture.functionNodes.set(11, fixture.checkedFunction.equalsGreaterThanToken);
      }
      const input = fixture.inputFor(body);
      const localExists = input.localExists;
      input.localExists = reference => reference.body === foreignBody ? foreignLocals[reference.local] !== undefined : localExists(reference);
      assertCompleteValue(verifyBody(input, body), []);
      // The decision's rows name the captured locals; the body states the same rows. Change both together to judge the
      // locals alone, and one of them to judge their agreement.
      const own = [{ body: fixture.functionBody, local: 0 }];
      const sequence = nodeViolation("capture-qualified", 2, "closure captures do not retain the real authored outer-local sequence");
      const agree = bodyViolation("capture-rows-agree", "body capture rows do not state the outcome of the closure that creates the body", fixture.functionBody);
      body.root.tsonic.closure = closureDecisionOf(4, own); body.captures = bodyRows(own);
      assertCompleteValue(verifyBody(input, body), [
        bodyViolation("capture-qualified", "capture inventory does not name a real qualified outer local", fixture.functionBody),
        bodyViolation("stable-order", "capture and nested-body inventories do not retain actual source order", fixture.functionBody),
        nodeViolation("capture-qualified", 2, "closure captures contain a local from the closure's own body"), sequence]);
      if (count === 2) {
        const reversed = [...captures].reverse();
        body.root.tsonic.closure = closureDecisionOf(4, reversed); body.captures = bodyRows(reversed);
        assertCompleteValue(verifyBody(input, body), [
          bodyViolation("stable-order", "capture and nested-body inventories do not retain actual source order", fixture.functionBody), sequence]);
      }
      body.root.tsonic.closure = closureDecisionOf(4, captures); body.captures = bodyRows(captures);
      assertCompleteValue(verifyBody(input, body), []);
      const missing = nodeViolation("cross-owner-qualified", 2, "local reference does not name an actual local in its declared body");
      for (const wrong of [[...captures, { body: foreignBody, local: count }], ...(count === 0 ? [] : [captures.slice(1)])]) {
        body.root.tsonic.closure = closureDecisionOf(4, wrong);
        // the foreign body has two locals: a row naming the third is a reference to no local
        assertCompleteValue(verifyBody(input, body), [agree, ...(wrong.some(local => local.local >= 2) ? [missing] : []), sequence]);
      }
      body.root.tsonic.closure = closureDecisionOf(4, captures, "captured-value");
      assertCompleteValue(verifyBody(input, body), count === 0 ? [] : [agree]);
      body.captures = bodyRows(captures, "captured-value");
      assertCompleteValue(verifyBody(input, body), []);
      body.root.tsonic.closure = closureDecisionOf(4, captures); body.captures = bodyRows(captures);
      assertCompleteValue(verifyBody(input, body), []);
    });
  }
}

test("F4 an ordinary actual argument cannot claim a tuple component", () => {
  const fixture = callScenario();
  fixture.decision.parameters[0].component = 0;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("authored-order-preserved", 2,
    "argument transport does not retain the original authored argument sequence")]);
  fixture.decision.parameters[0].component = null;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});


test("F4 a genuine zero-argument bodyless call has no invented optional or rest formal", () => {
  const fixture = argumentScenario("optional");
  fixture.parameters.length = 0;
  fixture.decision.parameters = [];
  fixture.application.arguments = [];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

for (const kind of ["ThisKeyword", "SuperKeyword"]) {
  test(`F4 actual ${kind} retains its explicit receiver role and value endpoints`, () => {
    const checked = { ...header(2, 1), kind, tsonic: { core: emptyCore(), role: "value", value: checkedValue() } };
    const typed = { ...header(2, 1), kind, tsonic: { ...typedValue(), role: kind === "ThisKeyword" ? "receiver" : "super",
      owner: ownerId, ...(kind === "SuperKeyword" ? { base: 0 } : {}) } };
    const fixture = expressionScenario(checked, typed, [], 3, []);
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    typed.tsonic = { role: "type-literal", type: 0 };
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [
      nodeViolation("occurrence-role", 2, "typed occurrence does not retain its authored occurrence role"),
      nodeViolation("typed-value-occurrence", 2, "authored value occurrence has no typed value endpoints"),
    ]);
  });
}

for (const kind of ["PrivateIdentifier"]) {
  test(`F4 actual ${kind} loses neither name-position nor value cofindings`, () => {
    const sourceName = (identity, text, parent) => ({ ...header(identity, parent), kind: "Identifier", text,
      tsonic: { core: emptyCore(), role: "type-name", resolution: { kind: "declarations", definitions: [ownerId] } } });
    const typedName = (identity, text, parent) => ({ ...header(identity, parent), kind: "Identifier", text,
      tsonic: { role: "type-name", type: 0, declarations: [ownerId] } });
    const checked = { ...header(2, 1), kind, ...(kind === "PrivateIdentifier" ? { text: "name" } :
      { left: sourceName(3, "Left", 2), right: sourceName(4, "Right", 2) }),
      tsonic: { core: emptyCore(), role: "type-name", resolution: { kind: "declarations", definitions: [ownerId] } } };
    const typed = { ...header(2, 1), kind, ...(kind === "PrivateIdentifier" ? { text: "name" } :
      { left: typedName(3, "Left", 2), right: typedName(4, "Right", 2) }),
      tsonic: { role: "declaration-name", declaration: { kind: "definition", definition: ownerId }, storage: null } };
    const fixture = expressionScenario(checked, typed, kind === "PrivateIdentifier" ? [] : [checked.left, checked.right], kind === "PrivateIdentifier" ? 3 : 5, []);
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [
      nodeViolation("occurrence-role", 2, "typed occurrence does not retain its authored occurrence role"),
      nodeViolation("name-role-position", 2, "name role does not match its original syntactic position"),
    ]);
    typed.tsonic = { role: "type-name", type: 0, declarations: [ownerId] };
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  });
}

test("F4 QualifiedName uses its genuine EntityName slot and complete body role vector", () => {
  const fixture = typeAliasModuleScenario(true);
  const sourceAlias = fixture.input.source.tree.statements.nodes[0];
  const sourceName = (id, text) => ({ ...header(id, 4), kind: "Identifier", text, tsonic: { core: emptyCore(), role: "type-name",
    resolution: { kind: "definition", definition: fixture.definition, aliases: [] } } });
  const name = (id, text) => ({ ...header(id, 4), kind: "Identifier", text,
    tsonic: { role: "type-name", type: 0, declarations: [fixture.definition] } });
  const source = { ...header(4, 3), kind: "QualifiedName", left: sourceName(5, "Left"), right: sourceName(6, "Right"),
    tsonic: { core: emptyCore(), role: "type-name", resolution: { kind: "declarations", definitions: [fixture.definition] } } };
  const typed = { ...header(4, 3), kind: "QualifiedName", left: name(5, "Left"), right: name(6, "Right"),
    tsonic: { role: "declaration-name", declaration: { kind: "definition", definition: fixture.definition }, storage: null } };
  sourceAlias.type = { ...header(3, 1), kind: "TypeReference", typeArguments: null, typeName: source,
    tsonic: { core: emptyCore(), type: available(0), referencedDefinitions: [fixture.definition] } };
  fixture.alias.type = { ...header(3, 1), kind: "TypeReference", typeArguments: null, typeName: typed,
    tsonic: { type: 0, declarations: [fixture.definition] } };
  fixture.input.source.tree.endOfFileToken = { ...header(7, 0), kind: "EndOfFile", tsonic: null };
  fixture.body.root.endOfFileToken = { ...header(7, 0), kind: "EndOfFile", tsonic: null };
  const nodes = new Map([sourceAlias.type, source, source.left, source.right, fixture.input.source.tree.endOfFileToken].map(node => [node.id, node]));
  const nodeOf = fixture.input.nodeOf;
  fixture.input.nodeOf = reference => reference.kind === "item" && reference.value.owner === fixture.definition
    ? nodes.get(reference.value.node) ?? nodeOf(reference) : nodeOf(reference);
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    nodeViolation("occurrence-role", 4, "typed occurrence does not retain its authored occurrence role"),
    nodeViolation("name-role-position", 4, "name role does not match its original syntactic position"),
  ]);
  typed.tsonic = { role: "type-name", type: 0, declarations: [fixture.definition] };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

function foreignMemberScenario(kind) {
  const fixture = memberScenario("element-access");
  const classDefinition = "D[M[P[api];surface];Container]";
  const fieldDefinition = "D[M[P[api];surface];Container/x]";
  const mappedDefinition = "D[M[P[api];mapped];Alias]";
  const parameterDefinition = "D[M[P[api];mapped];Alias/K]";
  const classOrigin = { module: "M[P[api];surface]", start: 0, length: 0, derived: [] };
  const mappedOrigin = { module: "M[P[api];mapped]", start: 0, length: 0, derived: [] };
  const fieldName = { ...header(2, 1), origin: classOrigin, kind: "Identifier", text: "x", tsonic: { core: emptyCore(),
    role: "property-name", key: available({ kind: "text", value: "x" }), origins: available([{ kind: "declared", declaration: fieldDefinition }]) } };
  const field = { ...header(1, 0), origin: classOrigin, kind: "PropertyDeclaration", modifiers: null, name: fieldName,
    postfixToken: null, type: null, initializer: null, tsonic: { core: emptyCore(), parent: classDefinition, attributes: [],
      memory: available(null), declaration: { kind: "definition", definition: fieldDefinition }, declaredType: available(0), inferredTypeBound: null, initializer: null } };
  const className = { ...header(3, 0), origin: classOrigin, kind: "Identifier", text: "Container", tsonic: { core: emptyCore(),
    role: "declaration-name", declaration: { kind: "definition", definition: classDefinition } } };
  const declaration = { ...header(0), origin: classOrigin, kind: "ClassDeclaration", modifiers: null, name: className,
    typeParameters: null, heritageClauses: null, members: nodeList([field]), tsonic: { core: emptyCore(), parent: null,
      attributes: [], memory: available(null), definition: classDefinition, parameters: [], members: [fieldDefinition] } };
  const parameterName = { ...header(3, 2), origin: mappedOrigin, kind: "Identifier", text: "K", tsonic: { core: emptyCore(),
    role: "type-name", resolution: { kind: "definition", definition: parameterDefinition, aliases: [] } } };
  const constraint = { ...header(4, 2), origin: mappedOrigin, kind: "StringKeyword", tsonic: { core: emptyCore(), type: available(0), referencedDefinitions: [] } };
  const parameter = { ...header(2, 1), origin: mappedOrigin, kind: "TypeParameter", modifiers: null, name: parameterName,
    constraint, expression: null, defaultType: null, tsonic: { core: emptyCore(), parent: mappedDefinition, attributes: [],
      memory: available(null), definition: parameterDefinition, parameter: { declaration: parameterDefinition, constraint: 0, default: null } } };
  const type = { ...header(5, 1), origin: mappedOrigin, kind: "StringKeyword", tsonic: { core: emptyCore(), type: available(0), referencedDefinitions: [] } };
  const mapped = { ...header(1, 0), origin: mappedOrigin, kind: "MappedType", readonlyToken: null, typeParameter: parameter,
    nameType: null, questionToken: null, type, members: null,
    tsonic: { core: emptyCore(), type: available(1), referencedDefinitions: [] } };
  const aliasName = { ...header(6, 0), origin: mappedOrigin, kind: "Identifier", text: "Alias", tsonic: { core: emptyCore(),
    role: "declaration-name", declaration: { kind: "definition", definition: mappedDefinition } } };
  const alias = { ...header(0), origin: mappedOrigin, kind: "TypeAliasDeclaration", modifiers: null, name: aliasName,
    typeParameters: null, type: mapped, tsonic: { core: emptyCore(), parent: null, attributes: [], memory: available(null),
      definition: mappedDefinition, parameters: [], type: available(1) } };
  const classNodes = new Map([declaration, field, fieldName, className].map(node => [node.id, node]));
  const fieldNodes = new Map([field, fieldName].map(node => [node.id, node]));
  const mappedNodes = new Map([alias, mapped, parameter, parameterName, constraint, type, aliasName].map(node => [node.id, node]));
  const parameterNodes = new Map([parameter, parameterName, constraint].map(node => [node.id, node]));
  const nodeOf = fixture.input.nodeOf;
  fixture.input.nodeOf = reference => reference.kind === "item" ? reference.value.owner === classDefinition
    ? classNodes.get(reference.value.node) ?? null : reference.value.owner === fieldDefinition ? fieldNodes.get(reference.value.node) ?? null
      : reference.value.owner === mappedDefinition ? mappedNodes.get(reference.value.node) ?? null : reference.value.owner === parameterDefinition
        ? parameterNodes.get(reference.value.node) ?? null : nodeOf(reference) : nodeOf(reference);
  const declarationOf = fixture.input.declarationOf;
  const declarations = new Map([classDefinition, fieldDefinition, mappedDefinition, parameterDefinition].map(definition =>
    [definition, { scope: emptyScope(), parameterCount: 0, endpoints: [] }]));
  fixture.input.declarationOf = selected => declarations.get(selected) ?? declarationOf(selected);
  const provenance = kind === "declared" ? { kind, declaration: fieldDefinition } : kind === "class-prototype"
    ? { kind, owner: classDefinition } : { kind: "mapped", owner: { kind: "item", value: { owner: mappedDefinition, node: 1 } }, key: fixture.decision.key };
  const member = fixture.table.members[0];
  member.origins = [provenance];
  member.readOrigins = [provenance];
  member.writeOrigins = [provenance];
  fixture.decision.origins = [provenance];
  if (kind === "declared") { fixture.decision.selectedDeclarations = [fieldDefinition]; fixture.decision.primary = fieldDefinition; }
  fixture.input.source.tree.statements.nodes[0].expression.tsonic.origins = available([provenance]);
  return { ...fixture, classDefinition, fieldDefinition, mappedDefinition, provenance };
}

for (const kind of ["declared", "class-prototype", "mapped"]) {
  test(`F4 real ${kind} member provenance retains its complete declared association`, () => {
    const fixture = foreignMemberScenario(kind);
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    fixture.decision.origins = [{ kind: "declared", declaration: ownerId }];
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("member-origin", 2,
      "member selection does not retain a real member key and its actual declared origins")]);
    fixture.decision.origins = [fixture.provenance];
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  });
}

test("actual typed numeric binding qualification preserves its own key and original width stop", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
  const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
  const { tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { verifyTir } = await import("../../packages/host/dist/ir-tir/index.js");
  const input = analysisInput(await loadFrontFixture(), "sdk-minimal", `
    export function read(source: { 16: boolean; 17: boolean }): boolean {
      const {0x10: value} = source;
      return !value;
    }
  `, ["read"]);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok");
  const typed = typeSourceBarrier(input, source.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const proof = typed.value.verifierOf(input.snapshot.entryPoint);
  const body = proof.module.bodies.find(row => row.root.kind === "Block" && row.bindings.kind === "instantiated");
  const element = body.root.statements.nodes[0].declarationList.declarations.nodes[0].name.elements.nodes[0];
  const original = element.propertyName.tsonic.key;
  const instance = { body: body.body, bindings: body.bindings };
  const ready = proof.memberTableOf(instance, { kind: "selection", node: element.id, ordinal: 0 });
  const table = ready.inventory;
  const sibling = table.members.find(row => row.key.kind === "number" && row.key.value.numerator === 17n);
  const verifyAt = (maximumWork, unreadSibling = false) => {
    const account = createAccount({ ...input.limits.dataflow, maximumWork });
    const pay = tirReadyReadAdmission(account);
    const requests = [];
    const owner = unreadSibling ? { ...proof, memberTableOf: (body, occurrence) => {
      const offered = proof.memberTableOf(body, occurrence);
      return offered !== ready ? offered : { ...offered, inventory: { ...table, members: table.members.map(row => row !== sibling ? row : {
        ...row, get key() { return assert.fail("later numeric inventory key after the first width refusal"); },
      }) } };
    } } : proof;
    const result = verifyTir(owner, request => {
      requests.push([request.kind, InvocationAccount.stateOf(account).work]);
      return pay(request);
    })(body);
    return { result, requests, stop: accountFailure(account), pay };
  };
  const limits = input.limits.dataflow;
  const complete = verifyAt(limits.maximumWork);
  assert.deepEqual(complete.result, { kind: "complete", violations: [] });
  const firstWidth = complete.requests.findIndex(([kind]) => kind === "member") + 1;
  assert.ok(firstWidth > 0);
  assert.equal(complete.requests[firstWidth][0], "source-field-proof");
  const cut = verifyAt(complete.requests[firstWidth][1], true);
  assert.equal(cut.result.kind === "resource-stop" && cut.result.stop === cut.stop, true);
  assert.equal(cut.pay({ kind: "prior" }) === cut.stop, true);
  assert.deepEqual(cut.requests, complete.requests.slice(0, firstWidth + 1));
  try {
    element.propertyName.tsonic.key = sibling.key;
    const crossed = verifyAt(limits.maximumWork).result;
    assert.equal(crossed.kind, "complete");
    assert.deepEqual(crossed.violations.map(row => [row.rule, row.site.node]), [["member-origin", element.id]]);
  } finally {
    element.propertyName.tsonic.key = original;
  }
});

test("F-3 source-only member selection cannot borrow a declaration identity", () => {
  const fixture = foreignMemberScenario("declared");
  const origin = { kind: "source-member", occurrence: { body: bodyId, node: 3 } };
  const member = fixture.table.members[0];
  member.origins = [origin];
  member.readOrigins = [origin];
  member.writeOrigins = [origin];
  fixture.decision.origins = [origin];
  fixture.input.source.tree.statements.nodes[0].expression.tsonic.origins = available([origin]);
  const mismatched = nodeViolation("member-origin", 2, "member selection does not retain a real member key and its actual declared origins");
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [mismatched]);
  fixture.decision.primary = null;
  fixture.decision.selectedDeclarations = [];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  fixture.decision.origins = [{ kind: "source-member", occurrence: { ...origin.occurrence, node: 4 } }];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [mismatched]);
});

test("intrinsic member inventory matches the exact retained symbol, not another intrinsic origin", () => {
  const fixture = foreignMemberScenario("declared");
  const origin = { kind: "intrinsic", symbol: "undefined" };
  const member = fixture.table.members[0];
  member.origins = [origin];
  member.readOrigins = [origin];
  member.writeOrigins = [origin];
  fixture.decision.origins = [origin];
  fixture.decision.primary = null;
  fixture.decision.selectedDeclarations = [];
  fixture.input.source.tree.statements.nodes[0].expression.tsonic.origins = available([origin]);
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  fixture.decision.origins = [{ kind: "intrinsic", symbol: "global-this" }];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [
    nodeViolation("member-origin", 2, "member selection does not retain a real member key and its actual declared origins"),
  ]);
});

for (const negative of ["primary-not-selected", "empty-selected", "other-selected"]) {
  test(`F4 primary/selected declaration association ${negative} uses real endpoints`, () => {
    const fixture = foreignMemberScenario("declared");
    if (negative === "primary-not-selected") fixture.decision.primary = fixture.classDefinition;
    if (negative === "empty-selected") fixture.decision.selectedDeclarations = [];
    if (negative === "other-selected") { fixture.decision.selectedDeclarations = [fixture.classDefinition]; fixture.decision.primary = null; }
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("member-origin", 2,
      "member selection does not retain a real member key and its actual declared origins")]);
    fixture.decision.primary = fixture.fieldDefinition;
    fixture.decision.selectedDeclarations = [fixture.fieldDefinition];
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  });
}

for (const [numerator, negativeZero] of [[1n, false], [0n, false], [0n, true]]) {
  test(`F4 actual numeric member key ${numerator}/${negativeZero} keeps the real literal`, () => {
    const fixture = memberScenario("element-access");
    const exact = { numerator, denominator: 1n, negativeZero };
    const text = negativeZero ? "-0" : String(numerator);
    const member = fixture.body.root.statements.nodes[0].node.expression;
    const sourceMember = fixture.input.source.tree.statements.nodes[0].expression;
    Object.assign(member.argumentExpression, { kind: "NumericLiteral", text,
      tsonic: { ...typedValue(), role: "value", value: exact } });
    Object.assign(sourceMember.argumentExpression, { kind: "NumericLiteral", text, tsonic: { core: emptyCore(), role: "value", value: checkedValue(),
      literal: { kind: "number", token: text, value: exact } } });
    const key = { kind: "number", value: exact };
    fixture.decision.key = key;
    fixture.table.members[0].key = key;
    fixture.decision.origins[0].key = key;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    fixture.decision.key = { kind: "number", value: { numerator: 2n, denominator: 1n, negativeZero: false } };
    assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("member-origin", 2,
      "member selection does not retain a real member key and its actual declared origins")]);
    fixture.decision.key = key;
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  });
}

test("F4 an actual named value without its real local slot keeps every storage cofinding", () => {
  const body = emptyModuleBody();
  const local = { body: bodyId, local: 0 };
  const declaration = { kind: "local", local };
  const name = { ...header(4, 3), kind: "Identifier", text: "v", tsonic: { role: "declaration-name", declaration, storage: 0 } };
  const sourceName = { ...header(4, 3), kind: "Identifier", text: "v", tsonic: { core: emptyCore(), role: "declaration-name", declaration } };
  const variable = { ...header(3, 2), kind: "VariableDeclaration", name, exclamationToken: null, type: null, initializer: null,
    tsonic: { declaration, storage: 0, initializer: null } };
  const sourceVariable = { ...header(3, 2), kind: "VariableDeclaration", name: sourceName, exclamationToken: null, type: null, initializer: null,
    tsonic: { core: emptyCore(), parent: ownerId, attributes: [], memory: available(null), declaration, declaredType: available(0), inferredTypeBound: null, initializer: null } };
  const list = { ...header(2, 1), kind: "VariableDeclarationList", declarations: nodeList([variable]), tsonic: { role: "ordinary" } };
  const sourceList = { ...header(2, 1), kind: "VariableDeclarationList", declarations: nodeList([sourceVariable]), tsonic: { core: emptyCore(), disposal: [] } };
  const statement = { ...header(1, 0), kind: "VariableStatement", modifiers: null, declarationList: list, tsonic: null };
  const sourceStatement = { ...header(1, 0), kind: "VariableStatement", modifiers: null, declarationList: sourceList, tsonic: null };
  const end = { ...header(5, 0), kind: "EndOfFile", tsonic: null };
  body.root.statements = nodeList([readyStatement(statement)]);
  body.root.endOfFileToken = { ...end };
  const input = emptyVerificationInput(body, [sourceStatement, sourceList, sourceVariable, sourceName, end]);
  input.source.tree.statements = nodeList([sourceStatement]);
  input.source.tree.endOfFileToken = end;
  const declarationRef = { kind: "body", value: { body: bodyId, node: 3 } };
  input.source.bodies[0].locals = [{ id: 0, declaration: declarationRef, name: "v", role: "binding", checkerSlot: available(0), capturedFrom: null, mutable: true }];
  assertCompleteValue(verifyBody(input, body), [
    bodyViolation("binding-storage", "local inventory does not retain the actual source binding inventory"),
    nodeViolation("local-storage", 4, "same-body local reference does not select a real local storage slot"),
    nodeViolation("local-storage", 3, "same-body local reference does not select a real local storage slot"),
    nodeViolation("binding-storage", 3, "binding occurrence does not retain its actual qualified local storage slot"),
    nodeViolation("binding-storage", 4, "binding occurrence does not retain its actual qualified local storage slot"),
  ]);
  body.locals = [{ id: 0, declaration: declarationRef, name: "v", role: "binding", storage: 0, capturedFrom: null, mutable: true }];
  assertCompleteValue(verifyBody(input, body), []);
  variable.tsonic.storage = 1;
  input.types.terms.push({ kind: "string" });
  assertCompleteValue(verifyBody(input, body), [nodeViolation("binding-storage", 3,
    "binding occurrence does not retain its actual qualified local storage slot")]);
});

test("F4 an actual symbol member key uses its real declaration and authored identifier", () => {
  const fixture = foreignMemberScenario("declared");
  const member = fixture.body.root.statements.nodes[0].node.expression;
  const sourceMember = fixture.input.source.tree.statements.nodes[0].expression;
  const key = { kind: "symbol", declaration: fixture.fieldDefinition };
  const symbolType = fixture.input.types.terms.length;
  fixture.input.types.terms.push({ kind: "literal", value: { kind: "unique-symbol", declaration: fixture.fieldDefinition }, base: 0 });
  fixture.input.nodeOf({ kind: "item", value: { owner: fixture.fieldDefinition, node: 1 } }).tsonic.declaredType = available(symbolType);
  Object.assign(member.argumentExpression, { kind: "Identifier", text: "key", tsonic: {
    ...typedValue(symbolType), role: "value", resolution: { kind: "definition", definition: fixture.fieldDefinition, aliases: [] } } });
  delete member.argumentExpression.tokenFlags;
  Object.assign(sourceMember.argumentExpression, { kind: "Identifier", text: "key", tsonic: { core: emptyCore(),
    role: "value", value: checkedValue(symbolType), resolution: { kind: "declarations", definitions: [fixture.fieldDefinition] } } });
  delete sourceMember.argumentExpression.tokenFlags;
  fixture.decision.key = key;
  fixture.table.members[0].key = key;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  fixture.decision.key = { kind: "symbol", declaration: fixture.classDefinition };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("member-origin", 2,
    "member selection does not retain a real member key and its actual declared origins")]);
  fixture.decision.key = key;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

for (const childFirst of [false, true]) {
  for (const kind of ["open", "error"]) {
    test(`F4 actual ${kind} propagation childFirst=${childFirst} keeps the entire body finding`, () => {
      const body = emptyModuleBody();
      body.completion = childFirst ? 2 : 1;
      const input = emptyVerificationInput(body);
      const leaf = kind === "error" ? { kind } : { kind, group: `G[${bodyId}]`, variable: 0 };
      input.types.terms.push(...(childFirst ? [leaf, { kind: "optional", value: 1 }] : [{ kind: "optional", value: 2 }, leaf]));
      assertCompleteValue(verifyBody(input, body), [bodyViolation(kind === "error" ? "error-diagnostic" : "type-closed",
        kind === "error" ? "error type is not accompanied by an actual error diagnostic at its source origin"
          : "typed reference does not reach a present closed type/signature graph")]);
      if (kind === "error") {
        input.diagnostics = [{ code: { kind: "checker", number: 999, rendered: "TS999" }, severity: "error",
          site: { kind: "source", origin: origin() }, source: null, evidence: [], message: "actual source error",
          arguments: [], related: [], fix: null }];
        assertCompleteValue(verifyBody(input, body), []);
      }
      input.types.terms[1] = { kind: "optional", value: 2 };
      input.types.terms[2] = { kind: "array", element: 1, readonly: false };
      input.diagnostics = [];
      assertCompleteValue(verifyBody(input, body), []);
    });
  }
}

test("F4 genuine error recovery retains both complete node findings until its exact diagnostic arrives", () => {
  const source = { ...header(2, 1), origin: origin(10, 1), kind: "Identifier", text: "missing",
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(1), resolution: { kind: "unresolved", checkerDiagnostic: null } } };
  const typed = { ...header(2, 1), origin: origin(10, 1), kind: "Identifier", text: "missing",
    tsonic: { ...typedValue(1), role: "value", resolution: { kind: "error", diagnostic: 0 } } };
  const fixture = expressionScenario(source, typed, [], 3, [{ kind: "error" }]);
  const expected = [nodeViolation("error-diagnostic", 2, "error type is not accompanied by an actual error diagnostic at its source origin"),
    nodeViolation("error-diagnostic", 2, "error resolution does not select an actual error diagnostic at its source origin")];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), expected);
  fixture.input.diagnostics = [{ code: { kind: "checker", number: 2304, rendered: "TS2304" }, severity: "error",
    site: { kind: "source", origin: origin() }, source: null, evidence: [], message: "missing name", arguments: [], related: [], fix: null }];
  assertCompleteValue(verifyBody(fixture.input, fixture.body), expected);
  fixture.input.diagnostics[0].site.origin = origin(10, 1);
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("F4 a genuine captured local cannot substitute another existing foreign local", () => {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  const outerDefinition = "D[M[P[foreign];source];outer]";
  const outerBody = "B[D[M[P[foreign];source];outer];function;0]";
  const definitions = ["D[M[P[foreign];source];outer/first]", "D[M[P[foreign];source];outer/second]"];
  const outerOrigin = { module: "M[P[foreign];source]", start: 0, length: 0, derived: [] };
  const parameters = definitions.map((definition, position) => ({ ...header(position, 10), origin: outerOrigin, kind: "Parameter",
    modifiers: null, dotDotDotToken: null, name: { ...header(position + 2, position), origin: outerOrigin, kind: "Identifier",
      text: position === 0 ? "first" : "second", tsonic: { core: emptyCore(), role: "declaration-name",
        declaration: { kind: "local", local: { body: outerBody, local: position } } } }, questionToken: null, type: null, initializer: null,
    tsonic: { core: emptyCore(), parent: outerDefinition, attributes: [], memory: available(null),
      declaration: { kind: "local", local: { body: outerBody, local: position } }, declaredType: available(0), inferredTypeBound: null, initializer: null } }));
  const locals = parameters.map((parameter, position) => ({ id: position, declaration: { kind: "item",
    value: { owner: definitions[position], node: parameter.id } }, name: parameter.name.text, role: "parameter",
    checkerSlot: available(0), capturedFrom: null, mutable: true }));
  const foreign = { body: outerBody, owner: outerDefinition, root: { ...header(10), origin: outerOrigin, kind: "FunctionExpression",
    modifiers: null, typeParameters: null, parameters: nodeList(parameters), type: null, fullSignature: null, asteriskToken: null,
    body: { ...header(11, 10), origin: outerOrigin, kind: "Block", statements: nodeList(), multiLine: false, tsonic: null }, name: null,
    tsonic: { core: emptyCore(), ...checkedValue(), parent: "D[M[P[foreign];source];]", attributes: [],
      definition: outerDefinition, parameters: [], signatures: [{ declaration: outerDefinition, role: "api-body", signature: 0, body: outerBody }],
      body: outerBody, captures: [] } },
    params: definitions.map((declaration, local) => ({ local, declaration, role: "required", passing: "by-value", initializer: null })),
    locals, captures: [], scopes: [], reachesEnd: null, suspension: null, candidateLists: [], nestedBodies: [] };
  const first = { body: outerBody, local: 0 };
  const declaration = { kind: "item", value: { owner: definitions[0], node: 0 } };
  body.params = [];
  body.root.parameters = nodeList();
  body.completion = 0;
  body.locals = [{ id: 0, declaration, name: "first", role: "capture", storage: 0, capturedFrom: first, mutable: true }];
  body.captures = bodyRows([first]);
  body.root.tsonic.closure = closureDecisionOf(4, [first]);
  fixture.checkedFunction.parameters = nodeList();
  fixture.checkedFunction.tsonic.captures = [first];
  fixture.originalFunction.params = [];
  fixture.originalFunction.locals = [{ id: 0, declaration, name: "first", role: "capture", checkerSlot: available(0), capturedFrom: first, mutable: true }];
  fixture.originalFunction.captures = [first];
  const value = body.root.body.statements.nodes[0].expression;
  const sourceValue = fixture.checkedFunction.body.statements.nodes[0].expression;
  value.text = "first";
  value.tsonic = { ...typedValue(), role: "value", resolution: { kind: "local", local: { body: fixture.functionBody, local: 0 } } };
  sourceValue.text = "first";
  sourceValue.tsonic = { core: emptyCore(), role: "value", value: checkedValue(), resolution: value.tsonic.resolution };
  for (const signature of fixture.types.signatures.slice(1)) { signature.parameters = []; signature.result = 0; }
  fixture.declarations.get(fixture.definition).parameterCount = 0;
  fixture.declarations.delete(fixture.valueDefinition);
  fixture.itemNodes.delete(fixture.valueDefinition);
  fixture.functionNodes.delete(5);
  fixture.functionNodes.delete(6);
  fixture.outerNodes.delete(5);
  fixture.outerNodes.delete(6);
  fixture.module.bodies = [fixture.outer, body];
  const input = fixture.inputFor(body);
  input.source.items = input.source.items.filter(item => item.definition !== fixture.valueDefinition);
  input.localExists = reference => reference.body === outerBody ? foreign.locals[reference.local] !== undefined
    : reference.body === fixture.functionBody && fixture.originalFunction.locals[reference.local] !== undefined;
  const nodeOf = input.nodeOf;
  const foreignNodes = new Map([foreign.root, foreign.root.body, ...parameters, ...parameters.map(parameter => parameter.name)].map(node => [node.id, node]));
  const parameterNodes = parameters.map(parameter => new Map([[parameter.id, parameter], [parameter.name.id, parameter.name]]));
  input.nodeOf = reference => reference.kind === "body" && reference.value.body === outerBody
    ? foreignNodes.get(reference.value.node) ?? null : reference.kind === "item" && reference.value.owner === definitions[0]
      ? parameterNodes[0].get(reference.value.node) ?? null : reference.kind === "item" && reference.value.owner === definitions[1]
        ? parameterNodes[1].get(reference.value.node) ?? null : nodeOf(reference);
  const declarationOf = input.declarationOf;
  input.declarationOf = selected => definitions.includes(selected) || selected === outerDefinition
    ? { scope: emptyScope(), parameterCount: selected === outerDefinition ? 2 : 0, endpoints: [] } : declarationOf(selected);
  assertCompleteValue(verifyBody(input, body), []);
  body.locals[0].declaration = { kind: "item", value: { owner: definitions[1], node: 1 } };
  assertCompleteValue(verifyBody(input, body), [bodyViolation("binding-storage",
    "local storage is not associated with its real original binding", fixture.functionBody)]);
  body.locals[0].declaration = declaration;
  body.locals[0].capturedFrom = { body: outerBody, local: 1 };
  assertCompleteValue(verifyBody(input, body), [bodyViolation("capture-qualified",
    "captured local does not retain its actual qualified outer binding", fixture.functionBody)]);
  body.locals[0].capturedFrom = first;
  assertCompleteValue(verifyBody(input, body), []);
});

test("F4 actual CallExpression deferred application retains its whole captured candidate input", () => {
  const fixture = argumentScenario("whole");
  const evidence = (node, type) => ({ type, component: { kind: "body", value: { body: bodyId, node } },
    category: { kind: "dynamic" }, numeric: null, sum: null, nominal: null, pointer: null });
  const context = { occurrence: { body: bodyId, node: 2 }, origin: origin(), bindings: emptyBindings() };
  const input = { context, kind: "call", callee: evidence(3, 1), receiver: null,
    typeArguments: [], arguments: [{ occurrence: { body: bodyId, node: 5 }, kind: "spread", value: evidence(5, 5), tuple: [evidence(5, 2), evidence(5, 2)] }],
    candidates: [{ ordinal: 0, declaration: fixture.definition, advertised: fixture.decision.advertised,
      advertisedSignature: fixture.decision.advertised.signature, api: fixture.decision.api, apiSignature: fixture.decision.api.signature,
      bindings: emptyBindings(), conditionalFailure: null }] };
  fixture.call.tsonic.application = { kind: "deferred", deferred: { invocation: { rule: "candidate", input }, result: 0 } };
  replaceScopeInventory(fixture.input, Array.from({ length: 4 }, emptyScope));
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  context.occurrence.node = 3;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("deferred-parameters", 2,
    "saved invocation does not retain its occurrence and complete captured rigid-parameter support")]);
  context.occurrence.node = 2;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

for (const mode of ["absent", "decided", "deferred"]) {
  test(`F4 actual value instantiation application ${mode} retains its full public outcome`, () => {
    const fixture = argumentScenario("optional");
    fixture.parameters.length = 0;
    fixture.decision.parameters = [];
    const source = fixture.input.source.tree.statements.nodes[0].expression;
    source.kind = "ExpressionWithTypeArguments";
    delete source.questionDotToken;
    delete source.arguments;
    source.tsonic = { core: emptyCore(), role: "value", value: checkedValue() };
    fixture.call.kind = "ExpressionWithTypeArguments";
    delete fixture.call.questionDotToken;
    delete fixture.call.arguments;
    const evidence = { type: 1, component: { kind: "body", value: { body: bodyId, node: 3 } }, category: { kind: "dynamic" },
      numeric: null, sum: null, nominal: null, pointer: null };
    const application = mode === "absent" ? null : mode === "decided" ? { kind: "decided", decision: fixture.decision } :
      { kind: "deferred", deferred: { invocation: { rule: "candidate", input: { context: { occurrence: { body: bodyId, node: 2 },
        origin: origin(), bindings: emptyBindings() }, kind: "call", callee: evidence, receiver: null, typeArguments: [], arguments: [],
        candidates: [{ ordinal: 0, declaration: fixture.definition, advertised: fixture.decision.advertised,
          advertisedSignature: fixture.decision.advertised.signature, api: fixture.decision.api,
          apiSignature: fixture.decision.api.signature, bindings: emptyBindings(), conditionalFailure: null }] } }, result: 0 } };
    fixture.call.tsonic = { ...typedValue(), role: "value", bindings: emptyBindings(), application };
    replaceScopeInventory(fixture.input, Array.from({ length: mode === "absent" ? 3 : 5 }, emptyScope));
    assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    if (mode === "decided") {
      fixture.input.types.signatures[1].declaration = ownerId;
      assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("call-endpoints", 2,
        "selected callable endpoints do not belong to their actual declarations and candidate")]);
      fixture.input.types.signatures[1].declaration = fixture.definition;
      assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
    }
  });
}

test("F4 a saved self-type conversion requires the genuine captured self owner", () => {
  const fixture = deferredConversionScenario();
  const selfType = fixture.types.terms.length;
  fixture.types.terms.push({ kind: "self", owner: fixture.definition });
  fixture.scope.selfOwners.push(fixture.definition);
  fixture.body.lexicalBindings.selfBindings.push({ kind: "rigid", owner: fixture.definition });
  fixture.body.root.tsonic.callable.template.lexicalBindings.selfBindings.push({ kind: "rigid", owner: fixture.definition });
  fixture.body.completion = selfType;
  fixture.types.signatures[1].result = selfType;
  const source = fixture.checkedFunction.body.statements.nodes[0].expression;
  source.kind = "ThisKeyword";
  delete source.text;
  source.tsonic = { core: emptyCore(), role: "value", value: checkedValue(selfType) };
  fixture.value.kind = "ThisKeyword";
  delete fixture.value.text;
  fixture.deferred.result = selfType;
  const evidence = { ...fixture.deferred.invocation.input.from, type: selfType, category: { kind: "dynamic" } };
  fixture.deferred.invocation.input.from = evidence;
  fixture.deferred.invocation.input.to = evidence;
  fixture.value.tsonic = { ...typedValue(selfType), role: "receiver", owner: fixture.definition,
    conversion: { kind: "deferred", deferred: fixture.deferred } };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  const receiver = fixture.value.tsonic;
  assert.notEqual(ownerId, fixture.definition);
  fixture.value.tsonic = { ...receiver, owner: ownerId };
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("occurrence-role", 9,
    "a polymorphic receiver must retain its Checked instance owner and actual lexical type")]);
  fixture.value.tsonic = receiver;
  const scopes = [...bodyScopes(fixture.input, fixture.body)];
  fixture.context.bindings = { ...fixture.body.lexicalBindings, selfBindings: [] };
  replaceScopeInventory(fixture.input, [scopes[0], { ...fixture.scope, selfOwners: [] }, scopes[2]]);
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("deferred-parameters", 9,
    "saved invocation does not retain its occurrence and complete captured rigid-parameter support")]);
  fixture.context.bindings = fixture.body.lexicalBindings;
  replaceScopeInventory(fixture.input, scopes);
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("a typed protocol cannot replace a genuine authored nonprotocol expression", () => {
  const fixture = callScenario("async");
  const body = fixture.functionTemplate;
  const input = fixture.inputFor(body);
  input.nominalOf = fixture.input.nominalOf;
  const statementId = fixture.nodes.end + 1;
  const expressionId = statementId + 1;
  const operandId = statementId + 2;
  const exact = { numerator: 1n, denominator: 1n, negativeZero: false };
  const operand = { ...header(operandId, expressionId), kind: "NumericLiteral", text: "1", tokenFlags: [],
    tsonic: { ...typedValue(3), role: "value", value: exact } };
  const checkedOperand = { ...header(operandId, expressionId), kind: "NumericLiteral", text: "1", tokenFlags: [],
    tsonic: { core: emptyCore(), role: "value", value: checkedValue(3),
      literal: { kind: "number", token: "1", value: exact } } };
  const typed = { ...header(expressionId, statementId), kind: "AwaitExpression", expression: operand,
    tsonic: { ...typedValue(3), protocol: { kind: "decided", decision: { kind: "await",
      asynchronous: true, steps: [], value: 3, completion: 3, sent: null, thrown: 0 } } } };
  const checked = { ...header(expressionId, statementId), kind: "VoidExpression", expression: checkedOperand,
    tsonic: { core: emptyCore(), ...checkedValue(3) } };
  const statement = { ...header(statementId, body.root.body.id), kind: "ExpressionStatement", expression: checked, tsonic: null };
  body.root.body.statements.nodes.unshift({ ...statement, expression: typed });
  fixture.checkedFunction.body.statements.nodes.unshift(statement);
  for (const node of [statement, checked, checkedOperand]) {
    fixture.functionNodes.set(node.id, node);
    fixture.outerNodes.set(node.id, node);
    fixture.itemNodes.get(fixture.definition).set(node.id, node);
  }
  const missingStep = nodeViolation("protocol-total", expressionId,
    "an await must retain its checked mechanism, actual operand and completed native result");
  assertCompleteValue(verifyBody(input, body), [
    nodeViolation("kind-children-shape", statementId, "typed syntax does not retain the authored kind, fields and child presence"),
    nodeViolation("kind-children-shape", expressionId, "typed syntax does not retain the authored kind, fields and child presence"),
    missingStep,
  ]);
  checked.kind = "AwaitExpression";
  checked.tsonic = { core: emptyCore(), ...checkedValue(3),
    protocol: available({ kind: "await", subject: operandId, completion: 3, route: { kind: "immediate" } }) };
  assertCompleteValue(verifyBody(input, body), [missingStep]);
});

test("F4 a real spread protocol's saved input retains the actual nullable channels", () => {
  const fixture = argumentScenario("whole");
  const spread = fixture.call.arguments.nodes[0];
  const evidence = type => ({ type, component: { kind: "body", value: { body: bodyId, node: 5 } },
    category: { kind: "dynamic" }, numeric: null, sum: null, nominal: null, pointer: null });
  const context = { occurrence: { body: bodyId, node: 4 }, origin: origin(), bindings: emptyBindings() };
  const input = { context, kind: "spread", asynchronous: false, subject: evidence(5), operands: [],
    completion: evidence(0), yielded: null, sent: evidence(0), thrown: evidence(0) };
  spread.tsonic.protocol = { kind: "deferred", deferred: { invocation: { rule: "protocol", input }, result: 5 } };
  replaceScopeInventory(fixture.input, Array.from({ length: 5 }, emptyScope));
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  context.occurrence.node = 2;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("deferred-parameters", 4,
    "saved invocation does not retain its occurrence and complete captured rigid-parameter support")]);
  context.occurrence.node = 4;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("F4 a genuine nonidentity refinement arm retains its explicit result endpoint", () => {
  const fixture = operationScenario();
  const component = { root: { kind: "body", value: { body: bodyId, node: 2 } }, path: [] };
  const narrowing = { kind: "narrowed", source: 1, result: 1,
    proof: { steps: [{ from: component, to: component, rule: "identity", premises: [] }], conclusion: 0 }, failure: "unwind" };
  fixture.typed.tsonic.narrowing = narrowing;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
  narrowing.result = 0;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("refinement-destination", 2,
    "refinement does not retain its value endpoint")]);
  narrowing.result = 1;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

test("an unrefined non-null occurrence retains the same already-present typed operand", async () => {
  const { verifyOccurrenceOperation } = await import("../../packages/host/dist/ir-tir/verify-occurrences.js");
  const table = { terms: [
    { kind: "primitive", primitive: "bool" },
    { kind: "string" },
    { kind: "literal", value: { kind: "boolean", value: false }, base: 0 },
    { kind: "intrinsic", intrinsic: "absence" },
    { kind: "literal", value: { kind: "absence" }, base: 3 },
    { kind: "optional", value: 0 },
  ], signatures: [] };
  for (const [type, operand, expected] of [
    [0, 0, []], [1, 1, []], [2, 2, []], [0, 1, ["operation-type"]],
    [3, 3, ["operation-type"]], [4, 4, ["operation-type"]], [5, 5, ["operation-type"]], [6, 6, ["operation-type"]],
  ]) {
    const expression = { ...header(5, 4), kind: "Identifier", text: "value",
      tsonic: { ...typedValue(operand), role: "value", resolution: { kind: "definition", definition: ownerId, aliases: [] } } };
    for (const narrowing of [null, { kind: "identity", type }]) {
      const tsonic = { ...typedValue(type), narrowing, evidenceIndex: null };
      const findings = [];
      verifyOccurrenceOperation({ ...header(4, 2), kind: "NonNullExpression", expression, tsonic }, table, null, null,
        rule => findings.push(rule));
      assert.deepEqual(findings, expected, `type ${type}, operand ${operand}, refinement ${narrowing?.kind ?? "none"}`);
    }
  }
});

test("F4 an otherwise correct actual member table cannot replace its real receiver", () => {
  const fixture = memberScenario("property-access");
  fixture.table.receiver = 0;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), [nodeViolation("member-origin", 2,
    "member inventory does not retain the actual receiver type")]);
  fixture.table.receiver = 1;
  assertCompleteValue(verifyBody(fixture.input, fixture.body), []);
});

after(async () => {
  try {
    const capture = await post("Profiler.takePreciseCoverage");
    const urls = new Set(runtimeFiles.map(path => pathToFileURL(path).href));
    const result = capture.result.filter(script => urls.has(script.url));
    const sources = [];
    for (const script of result) {
      const actual = await post("Debugger.getScriptSource", { scriptId: script.scriptId });
      sources.push({ scriptId: script.scriptId, url: script.url, text: actual.scriptSource });
    }
    await post("Profiler.stopPreciseCoverage");
    const raw = [{ ...capture, result, sources }];
    const report = checkCoverage({ canonical: realpathSync, readText: path => readFileSync(path, "utf8"), parse: parseSources,
      project: (url, text) => ({ path: fileURLToPath(url), text }) },
    [...runtimeFiles, resolve(repository, "packages/host/src/ir-tir/contract.ts")], raw);
    const directory = resolve(repository, ".temp/ir-tir-coverage");
    mkdirSync(directory, { recursive: true });
    writeFileSync(resolve(directory, "raw-v8.json"), `${JSON.stringify(raw)}\n`);
    writeFileSync(resolve(directory, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(resolve(directory, "source-inputs.json"), `${JSON.stringify(sourceFiles.map(path => ({ path,
      hash: createHash("sha256").update(readFileSync(resolve(repository, path))).digest("hex") })), null, 2)}\n`);
    assert.deepEqual(result.map(script => script.url).sort(), [...urls].sort(),
      "all current actual runtime owners need distinct source-identified raw V8 evidence");
    assert.equal(report.status, "passed", JSON.stringify(report.findings).slice(0, 6000));
    assert.equal(report.files.filter(file => file.status === "covered").length, productNames.length);
    assert.equal(report.files.filter(file => file.status === "not-applicable").length, 1);
    for (const file of report.files.filter(file => file.status === "covered")) {
      assert.equal(file.lines, 100, basename(file.path));
      assert.equal(file.branches, 100, basename(file.path));
      assert.equal(file.functions, 100, basename(file.path));
    }
  } finally { profiler.disconnect(); }
});
test("header binding verification reads only its actual owning checked and published parameter inventories", async () => {
  const { verifyBindingSlots } = await import("../../packages/host/dist/ir-tir/verify-instances.js");
  const { walkSyntaxTree } = await import("../../packages/host/dist/ir-hir/index.js");
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  const input = fixture.inputFor(body);
  const sources = new Map(input.source.bodies.map(source => [source.body, source]));
  for (const source of sources.values()) if (source !== fixture.originalFunction)
    Object.defineProperty(source, "params", { get: () => assert.fail("an unrelated checked formal inventory was read") });
  for (const published of input.module.bodies) if (published !== body)
    Object.defineProperty(published, "params", { get: () => assert.fail("an unrelated published header inventory was read") });
  const actual = fixture.originalFunction.params;
  let reads = 0;
  Object.defineProperty(fixture.originalFunction, "params", { get: () => { reads++; return actual; } });
  const findings = [];
  const emit = (rule, node, detail) => findings.push({ rule, node: node?.id ?? null, detail });
  const structure = structureOf(body);
  verifyBindingSlots(body, structure, fixture.functionNodes, sources, input.module.bodies, input, emit, admitFixtureRead());
  assert.deepEqual(findings, []);
  assert.equal(reads, 1, "the actual owning formal inventory is indexed once");
  sources.delete(body.body);
  verifyBindingSlots(body, structure, fixture.functionNodes, sources, input.module.bodies, input, emit, admitFixtureRead());
  assert.equal(findings.some(value => value.rule === "parameter-order"), true,
    "a missing owning inventory is not silently accepted");
});

test("nested header ownership reads only the exact parametric callable publication", async () => {
  const { verifyBindingSlots } = await import("../../packages/host/dist/ir-tir/verify-instances.js");
  const { nativeFactsFixture } = await import("./fixtures/native-facts.mjs");
  for (const kind of ["FunctionExpression", "FunctionDeclaration"]) {
    const fixture = genericFunctionScenario();
    const body = fixture.outer;
    const nested = fixture.functionTemplate;
    const input = { ...fixture.inputFor(body), selectedNativeFacts: nativeFactsFixture({ captureFreeCallableCreation: "native-value" }) };
    const callable = kind === "FunctionExpression" ? nested.root
      : { ...nested.root, kind, tsonic: nested.root.tsonic.callable };
    body.root.statements.nodes[0] = kind === "FunctionDeclaration" ? { kind: "ready-callable", node: callable }
      : readyStatement({ ...body.root.statements.nodes[0].node, expression: callable });
    const structure = structureOf(body);
    const sources = new Map(input.source.bodies.map(source => [source.body, source]));
    const findings = [];
    const emit = (rule, node) => findings.push({ rule, node: node?.id ?? null });
    const queries = [];
    const child = { ...nested, root: callable.body };
    let publication = child;
    const bodyOf = instance => { queries.push(instance); return publication; };
    const verify = () => verifyBindingSlots(body, structure, fixture.functionNodes, sources, input.module.bodies, { ...input, bodyOf }, emit, admitFixtureRead());
    verify();
    assert.deepEqual(findings, [], kind);
    assert.deepEqual(queries, [{ body: nested.body, bindings: { kind: "parametric" } }]);
    assert.deepEqual(checkTirAdmissionCuts(admitFixtureRead, (admit, read) =>
      verifyBindingSlots(body, structure, fixture.functionNodes, sources, input.module.bodies, { ...input, bodyOf: instance => {
        read("bodyOf");
        return bodyOf(instance);
      } }, emit, admit)), ["bodyOf"]);
    for (const wrong of [null, { ...child, body: body.body }, { ...child, owner: body.owner }, fixture.instances[0],
      ...(kind === "FunctionExpression" ? [{ ...child, root: { ...child.root } }] : [])]) {
      publication = wrong;
      findings.length = 0;
      verify();
      assert.equal(findings.some(value => value.rule === "parameter-order"), true,
        `${kind}: an absent, foreign or instantiated row cannot own this parametric header`);
      assert.equal(findings.some(value => value.rule === "binding-storage"), true,
        `${kind}: nested header names cannot borrow the enclosing callable's locals`);
    }
    const selected = kind === "FunctionExpression" ? callable.tsonic.callable : callable.tsonic;
    const template = selected.template;
    selected.template = null;
    queries.length = 0;
    verify();
    assert.equal(queries.length, 0, "a genuinely bodyless callable demands no publication");
    selected.template = { ...template, body: body.body };
    publication = child;
    verify();
    assert.deepEqual(queries, [{ body: body.body, bindings: { kind: "parametric" } }],
      "a foreign occurrence cannot become the current root merely by claiming its body key");
  }
});

test("capture binding verification indexes each demanded owner's formal local relation once", async () => {
  const { verifyBindingSlots } = await import("../../packages/host/dist/ir-tir/verify-instances.js");
  const { encodeDefId } = await import("../../packages/host/dist/ids/index.js");
  for (const count of [8, 64, 256]) {
    const fixture = genericFunctionScenario();
    const body = fixture.functionTemplate;
    const input = fixture.inputFor(body);
    const outer = input.source.bodies.find(source => source.body === bodyId);
    let localReads = 0;
    let inventoryReads = 0;
    const formals = Array.from({ length: count }, (_, index) => ({
      get local() { localReads++; return index; }, declaration: encodeDefId({ module: moduleId,
        segments: [{ name: `formal${index}`, ordinal: 0 }] }), role: "required",
      passing: index % 2 === 0 ? "borrow-mut" : "by-value", initializer: null,
    }));
    outer.locals = Array.from({ length: count + 2 }, (_, index) => ({ id: index,
      declaration: { kind: "body", value: { body: bodyId, node: 0 } }, name: `p${index}`,
      role: index === count + 1 ? "capture" : "parameter", checkerSlot: available(0), capturedFrom: null, mutable: false }));
    Object.defineProperty(outer, "params", { get: () => { inventoryReads++; return formals; } });
    const captures = outer.locals.map(local => ({ body: bodyId, local: local.id }));
    fixture.checkedFunction.tsonic.captures = captures;
    const evidence = { type: 3, component: { kind: "body", value: { body: body.body, node: body.root.id } },
      category: { kind: "known", category: "number" }, numeric: null, sum: null, nominal: null, pointer: null };
    const saved = captures.map((local, index) => ({ local, value: evidence, reassignable: false,
      incoming: index < count ? { kind: "parameter", passing: formals[index].passing }
        : index === count ? { kind: "binding" } : { kind: "parameter", passing: "move" } }));
    const deferred = captures => ({ kind: "deferred", deferred: { result: 4, invocation: { rule: "closure", input: {
      context: { occurrence: { body: body.body, node: body.root.id }, origin: origin(), bindings: body.lexicalBindings },
      callable: { ...evidence, type: 4, category: { kind: "known", category: "callable" } }, captures } } } });
    body.root.tsonic.closure = deferred(saved);
    const findings = [];
    const emit = (rule, node) => findings.push({ rule, node: node?.id ?? null });
    const sources = new Map(input.source.bodies.map(source => [source.body, source]));
    const verify = () => verifyBindingSlots(body, structureOf(body), fixture.functionNodes, sources, input.module.bodies, input, emit, admitFixtureRead());
    verify();
    assert.deepEqual(findings, []);
    assert.equal(inventoryReads, 1, "all captured formals borrow the same actual demanded-owner inventory");
    assert.equal(localReads, count * 2, "one formal index read and one exact local match per captured formal");
    for (const index of [count - 1, count]) {
      findings.length = 0;
      body.root.tsonic.closure = deferred(saved.map((capture, position) => position === index
        ? { ...capture, incoming: position === count ? { kind: "parameter", passing: "by-value" } : { kind: "binding" } } : capture));
      verify();
      assert.equal(findings.some(finding => finding.rule === "closure-capture-binding"), true,
        "a pattern-bound child remains its own binding and a real formal retains its exact passing evidence");
    }
    findings.length = 0;
    body.root.tsonic.closure = deferred(saved.map((capture, index) => index === 0
      ? { ...capture, local: { ...capture.local, local: -0 }, incoming: { kind: "parameter", passing: "move" } } : capture));
    verify();
    assert.equal(findings.some(finding => finding.rule === "capture-qualified"), true);
    assert.equal(findings.some(finding => finding.rule === "closure-capture-binding"), false,
      "a nonidentical local index cannot borrow another formal's passing evidence");
  }
});

test("a parametric body reuses its exact canonical selected header rather than a detached equal copy", () => {
  const fixture = genericFunctionScenario();
  const body = fixture.functionTemplate;
  assertCompleteValue(verifyBody(fixture.inputFor(body), body), []);
  const canonical = body.params[0];
  body.params = [structuredClone(canonical)];
  assert.equal(verifyBody(fixture.inputFor(body), body).some(value => value.rule === "module-node-identity"), true);
  body.params = [canonical];
  assertCompleteValue(verifyBody(fixture.inputFor(body), body), []);
});
