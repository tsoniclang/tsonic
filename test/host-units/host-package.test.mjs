import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import * as host from "@tsonic/host";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { accountFailure, createAccount } from "../../packages/host/dist/dataflow/index.js";
import { InvocationAccount } from "../../packages/host/dist/dataflow/account.js";
import { captureSelection } from "./fixtures/configuration-cost.mjs";
import { selectionCapture } from "../../packages/host/dist/pipeline/capture-selection.js";

const ok = value => ({ kind: "ok", value, diagnostics: [] });

function requestFor(input) {
  return { limits: input.limits, targetModule: input.snapshot.source.input.packages.rootPackage, capabilityModules: [],
    get selection() { return input.snapshot.selection; }, get source() {
      const snapshot = input.snapshot;
      return { input: snapshot.source.input, entryPoint: snapshot.entryPoint, externalEntries: snapshot.contributions.externalEntries };
    } };
}

function suppliedBy(input, declarations = []) {
  return { declarations, get contributions() { return input.snapshot.contributions; },
    get nativeFacts() { return input.snapshot.nativeFacts; }, get extensions() { return input.extensions; } };
}

test("the installed source module invokes only its actual named factory under its package and version", async () => {
  const directory = mkdtempSync(join(tmpdir(), "tsonic-source-"));
  try {
    const root = join(directory, "pack");
    const nested = join(root, "node_modules", "peer");
    mkdirSync(nested, { recursive: true });
    const manifest = JSON.stringify({ name: "selected", version: "2.3.4", type: "module" });
    writeFileSync(join(root, "package.json"), manifest);
    writeFileSync(join(nested, "package.json"), manifest);
    const source = join(root, "source.js");
    const peer = join(nested, "source.js");
    const ran = join(directory, "ran");
    writeFileSync(source, "await Promise.resolve(); export const make = (...args) => args; export const other = () => { throw Error('wrong factory ran'); };");
    writeFileSync(peer, `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(ran)}, 'ran'); export const make = (...args) => args;`);
    const alias = join(root, "alias.js");
    symlinkSync(peer, alias);
    for (const path of [peer, alias]) {
      const denied = await host.loadPackageSourceModule(root, pathToFileURL(path).href);
      assert.equal(denied.kind, "refused");
      assert.equal(denied.diagnostics[0].code.rendered, "TSONIC_PACKAGE_SOURCE_INVALID");
      assert.equal(existsSync(ran), false);
    }
    const url = pathToFileURL(source).href;
    const loaded = await host.loadPackageSourceModule(root, url);
    assert.equal(loaded.kind, "ok", loaded.diagnostics[0]?.message);
    const module = await import(url);
    const sameNamePeer = await import(pathToFileURL(peer).href);
    const invalidName = { toString() { assert.fail("An export name must not be coerced."); } };
    for (const [kind, name] of [["other", "other"], ["semantics-module", invalidName], ["compiler-extension", ""]]) {
      const denied = loaded.value.instantiate(kind, name, module.other);
      assert.equal(denied.kind, "refused");
      assert.equal(denied.diagnostics[0].code.rendered, "TSONIC_PACKAGE_SOURCE_INVALID");
    }
    for (const [name, candidate] of [["make", module.other], ["make", sameNamePeer.make], ["missing", module.other]]) {
      const denied = loaded.value.instantiate("semantics-module", name, candidate);
      assert.equal(denied.kind, "refused");
      assert.match(denied.diagnostics[0].message, /does not export the requested factory/u);
    }
    const input = {};
    const issued = loaded.value.instantiate("semantics-module", "make", module.make, input);
    const fixture = await loadFrontFixture();
    assert.equal(issued.kind, "ok", issued.diagnostics[0]?.message);
    assert.deepEqual(issued.value.reference, { package: fixture.packageOf(root), moduleSpecifier: "./source.js", exportId: "make", version: "2.3.4" });
    assert.equal(issued.value.value.kind, "semantics-module");
    assert.equal(issued.value.value.value[0] === input, true);
    const request = requestFor(analysisInput(fixture, "sdk-minimal"));
    const crossed = host.compilePreparedTarget(request, { package: loaded.value.package,
      get withSession() { assert.fail("A different installed package was opened."); } });
    assert.equal(crossed.kind, "refused");
    assert.equal(crossed.diagnostics[0].code.rendered, "TSONIC_TARGET_PACKAGE_MISMATCH");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("a selected plugin opens the captured package entry and invokes its own factory once", async () => {
  const fixture = await loadFrontFixture();
  const root = mkdtempSync(join(tmpdir(), "tsonic-plugin-"));
  try {
    const entry = join(root, "index.js");
    const marker = join(root, "opened");
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "@fixture/measure", version: "2.3.4", type: "module",
      exports: "./index.js", tsonic: { kind: "plugin", contractVersion: 1, entry: "." } }));
    writeFileSync(entry, `import { appendFileSync } from "node:fs";
      appendFileSync(${JSON.stringify(marker)}, "import ");
      export function createTsonicPlugin() { appendFileSync(${JSON.stringify(marker)}, "factory "); return { kind: "target-capability", id: "measures", targetId: "native" }; }`);
    const request = { package: fixture.packageOf(root), packageName: "@fixture/measure", packageRoot: root, entry };
    for (const other of [{ ...request, package: fixture.packageOf("/peer") }, { ...request, packageName: "peer" }]) {
      assert.equal((await host.loadPackagePlugin(other)).kind, "refused");
      assert.equal(existsSync(marker), false);
    }
    const opened = await host.loadPackagePlugin(request);
    assert.equal(opened.kind, "ok", opened.diagnostics[0]?.message);
    assert.deepEqual(opened.value.reference, { package: request.package, version: "2.3.4", moduleSpecifier: "./index.js", exportId: "createTsonicPlugin" });
    assert.deepEqual(opened.value.plugin, { kind: "target-capability", id: "measures", targetId: "native" });
    assert.equal(readFileSync(marker, "utf8"), "import factory ");
    const input = analysisInput(fixture, "sdk-minimal");
    const peer = fixture.packageOf("/peer");
    const requested = { ...requestFor(input), selection: { ...input.snapshot.selection, capabilityIds: ["measures", "other"] },
      capabilityModules: [opened.value.reference.package, peer] };
    for (const offered of [[], [peer, opened.value.reference.package], [opened.value.reference.package]]) {
      const denied = host.compilePreparedTarget(requested, { package: requested.targetModule, capabilityModules: offered,
        get withSession() { assert.fail("A missing or crossed capability opened the target."); } });
      assert.equal(denied.kind, "refused");
      assert.equal(denied.diagnostics[0].code.rendered, "TSONIC_CAPABILITY_PACKAGE_MISMATCH");
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the Host package prepares source and hands off only the completed selected program", async () => {
  assert.deepEqual(Object.keys(host).sort(), [
    "analyzeHostProgram", "bindingVectorKey", "compilePreparedTarget", "createCheckerExtensions", "decodeModuleId", "fixedFormalCount", "hostDiagnosticCode",
    "importPreparationOf", "instanceKey", "loadPackagePlugin", "loadPackageSourceModule", "nativeStringUnionBaseOf", "optionalValueDomainOf", "prepareImports",
  ]);
  await assert.rejects(import("@tsonic/host/dist/pipeline/index.js"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
  const fixtures = await loadFrontFixture();
  const fixture = { ...fixtures, front: { ...fixtures.front, createCheckerExtensions: host.createCheckerExtensions } };
  for (const [source, positive] of [
    ["export const answer = 42;\n"
      + "export function add(left: Native, right: Native): Native { return left + right; }\n"
      + "export function total(): Native { return add(20, 22); }", true],
    ["export function total(): Native { return missing; }", false],
  ]) {
    const input = await nativeInt32Input(fixture, source, true, ["total"]);
    const prepared = host.prepareImports({ navigationCapture: input.limits.navigationCapture }, input.snapshot.source.input);
    assert.equal(prepared.kind, "ok", prepared.diagnostics[0]?.message);
    const imports = host.importPreparationOf(prepared.value.receipt);
    assert.equal(imports.files.find(file => file.fileName === "/project/src/main.ts").references[0].resolution.kind, "resolved");
    const previous = input.snapshot.nativeFacts;
    const nativeFacts = { ...previous, integerOverflow: [
      { carrier: "int32", operation: "add", result: "int32", law: "wrap" },
      ...previous.integerOverflow.filter(row => row.carrier !== "int32" || row.operation !== "add"),
    ] };
    let handoffs = 0;
    let selections = 0;
    const { selection, ...snapshot } = input.snapshot;
    const options = selection.target.options;
    const inputs = {
      snapshot: { ...snapshot, source: prepared.value, nativeFacts,
        get selection() {
          selections += 1;
          assert.equal(selections, 1, "the target must reuse the selection captured for analysis");
          return selection;
        },
      }, limits: input.limits,
      extensions: input.extensions,
    };
    const emitted = { kind: "ok", value: { artifacts: [], roots: [], contracts: [] }, diagnostics: [] };
    const events = [];
    const result = host.compilePreparedTarget(requestFor(inputs), { package: input.snapshot.source.input.packages.rootPackage, capabilityModules: [], withSession(selected, compile) {
      events.push("open");
      try {
        return compile({ supplySource() { events.push("prepare"); return ok(suppliedBy(inputs)); },
          handoff(program, selectedOptions) {
            events.push("handoff");
            assert.equal(selectedOptions === selected.target.options, true);
            handoffs += 1;
            assert.equal(positive, true, "source refusal must not enter the target");
            assert.deepEqual(selectedOptions, options);
            assert.equal(selectedOptions === options, false);
            const actual = program.modules.find(chapter => chapter.module === input.snapshot.entryPoint);
            const total = program.index.initialization.external.find(entry => entry.name === "total");
            const body = actual.bodies.find(row => row.kind === "selected" && total.definitions.includes(row.tir.owner));
            const calls = body.mir.blocks.map(block => block.terminator).filter(terminator => terminator.kind === "call");
            assert.equal(calls.length, 1);
            const [terminator] = calls;
            assert.equal(terminator.callee.kind, "direct");
            const activation = host.instanceKey(terminator.callee.resolution.activation);
            const add = actual.bodies.find(row => row.kind === "selected" && host.instanceKey(row.instance) === activation);
            const signature = program.index.types.signatures[add.tir.signature];
            assert.deepEqual(signature.parameters.map(formal => program.index.types.terms[formal.type].primitive), ["int32", "int32"]);
            assert.equal(program.index.types.terms[body.mir.result].primitive, "int32");
            assert.deepEqual(terminator.arguments.map(argument => {
              assert.equal(argument.kind, "value");
              assert.equal(argument.operand.kind, "constant");
              const constant = body.mir.constants[argument.operand.constant];
              assert.equal(program.index.types.terms[constant.type].primitive, "int32");
              return constant.value.value.value.numerator;
            }), [20n, 22n]);
            return emitted;
          } });
      } finally {
        events.push("close");
      }
    } });
    assert.deepEqual(events, positive ? ["open", "prepare", "handoff", "close"] : ["open", "prepare", "close"]);
    assert.equal(selections, 1);
    assert.equal(handoffs, positive ? 1 : 0);
    if (positive) {
      assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
      assert.equal(result.value === emitted.value, true);
    } else {
      assert.equal(result.kind, "refused");
      assert.deepEqual(result.diagnostics.map(item => item.code.rendered), ["TS2304"]);
      const text = prepared.value.input.packages.files.find(file => file.path === "/project/src/main.ts").text;
      assert.equal(result.diagnostics[0].site.origin.start, text.indexOf("missing"));
    }
  }
});

test("public Host input capture refuses before the first unpaid configuration pull", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", "export function echo(value:boolean):boolean { return value; }", ["echo"]);
  for (const compile of [host.analyzeHostProgram, input => host.compilePreparedTarget(requestFor(input), {
    get package() { assert.fail("Unadmitted selection read the package."); }, withSession: () => assert.fail("refusal opened the target") })]) {
    for (const width of [1, 1024]) {
      let reads = 0;
      const fields = Array.from({ length: width }, (_, index) => {
        const pair = [`option${index}`, "value"];
        Object.defineProperty(pair, 1, { enumerable: true, get() { reads += 1; return "value"; } });
        return pair;
      });
      const { selection } = input.snapshot;
      const snapshot = { ...input.snapshot, selection: { ...selection, target: { ...selection.target, options: { kind: "record", fields } } } };
      for (const dataflow of [{ maximumWork: 0, maximumResultEntries: 1000 }, { maximumWork: 1000, maximumResultEntries: 0 }]) {
        const result = compile({ ...input, snapshot, limits: { ...input.limits, dataflow } });
        assert.equal(result.kind, "refused");
        assert.deepEqual(result.diagnostics.map(row => row.code.rendered), ["TSONIC_COMPILER_RESOURCE_LIMIT"]);
        assert.equal(reads, 0);
        assert.equal("value" in result, false);
      }
    }
  }
});

test("portable integer width is retained and read once at its admitted configuration field", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal");
  let meter = createAccount(input.limits.dataflow);
  let reads = 0;
  let prefix;
  const raw = { get minimum() {
    reads += 1;
    const { work, entries } = InvocationAccount.stateOf(meter);
    prefix = { work, entries };
    return 32;
  } };
  const snapshot = { ...input.snapshot, nativeFacts: { ...input.snapshot.nativeFacts,
    nativeIntegerWidths: [{ carrier: "native-uint", bits: raw }] } };
  const result = captureSelection(meter, snapshot);
  assert.equal(result.kind, "complete");
  const [width] = result.value.nativeFacts.nativeIntegerWidths;
  assert.deepEqual(width.bits, { minimum: 32 });
  assert.equal(width.bits === raw, false);
  assert.equal(reads, 1);
  for (const [dimension, maximum] of [["maximumWork", prefix.work - 1], ["maximumResultEntries", prefix.entries - 1]]) {
    reads = 0;
    meter = createAccount({ ...input.limits.dataflow, [dimension]: maximum });
    const stop = captureSelection(meter, snapshot);
    assert.equal(stop === accountFailure(meter), true);
    assert.equal(captureSelection(meter, snapshot) === stop, true);
    assert.equal(reads, 0);
  }
});

test("target setup and prepared input capture spend one invocation budget in order", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal");
  const request = requestFor(input);
  const meter = createAccount(input.limits.dataflow);
  assert.equal(selectionCapture(meter).target(request).kind, "complete");
  const { work, entries } = InvocationAccount.stateOf(meter);
  for (const [dimension, maximum, expectedOpens] of [
    ["maximumWork", work - 1, 0], ["maximumWork", work, 1],
    ["maximumResultEntries", entries - 1, 0], ["maximumResultEntries", entries, 1],
  ]) {
    let opens = 0;
    let pulls = 0;
    const result = host.compilePreparedTarget({ ...request, limits: { ...input.limits,
      dataflow: { ...input.limits.dataflow, [dimension]: maximum } } }, { package: request.targetModule, capabilityModules: [], withSession(_, compile) {
      opens += 1;
      return compile({ supplySource: () => ok({ get extensions() { assert.fail("Unadmitted inputs opened the checker table"); },
        get contributions() { pulls += 1; return input.snapshot.contributions; },
        get nativeFacts() { assert.fail("Source input exhaustion reached native facts"); },
      }), handoff: () => assert.fail("No program may escape a partial input capture") });
    } });
    assert.equal(opens, expectedOpens);
    assert.equal(pulls, dimension === "maximumResultEntries" && expectedOpens === 1 ? 1 : 0);
    assert.equal(result.kind, "refused");
    assert.equal(result.diagnostics.length, 1);
    assert.equal(result.diagnostics[0].code.rendered, "TSONIC_COMPILER_RESOURCE_LIMIT");
    assert.equal(result.diagnostics[0].evidence[1], opens === 0 ? "CompilePreparedTarget" : "AnalyzeHostProgram");
    assert.equal("value" in result, false);
  }
});

test("the Host owns the same completed option values through a stack-safe handoff", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", "export function echo(value:boolean):boolean { return value; }", ["echo"]);
  const leaf = ["original"];
  let nested = leaf;
  for (let depth = 0; depth < 4096; depth += 1) nested = [nested];
  let pulls = 0;
  const pair = ["deep", nested];
  Object.defineProperty(pair, 1, { enumerable: true, get() { pulls += 1; return nested; } });
  const shared = { kind: "record", fields: [["owned", true]] };
  const options = { kind: "record", fields: [pair, ["left", shared], ["right", shared]] };
  const { selection } = input.snapshot;
  const submittedSurfaces = [...selection.surfaceIds];
  const snapshot = { ...input.snapshot, selection: { ...selection, surfaceIds: submittedSurfaces, target: { ...selection.target, options } } };
  const result = host.compilePreparedTarget(requestFor({ ...input, snapshot }), { package: input.snapshot.source.input.packages.rootPackage, capabilityModules: [], withSession: (captured, compile) => compile({
    supplySource() {
      leaf[0] = "changed while opening the session";
      options.fields[0] = ["replaced", false];
      shared.fields.push(["extra", true]);
      submittedSurfaces.push("foreign");
      return ok(suppliedBy(input));
    },
    handoff(_, selected) {
      assert.equal(selected === captured.target.options, true);
      let value = selected.fields[0][1];
      for (let depth = 0; depth <= 4096; depth += 1) {
        assert.equal(Array.isArray(value), true);
        value = value[0];
      }
      assert.equal(value, "original");
      const original = { kind: "record", fields: [["owned", true]] };
      assert.deepEqual(selected.fields.slice(1), [["left", original], ["right", original]]);
      assert.deepEqual(captured.surfaceIds, selection.surfaceIds);
      return { kind: "ok", value: { artifacts: [], roots: [], contracts: [] }, diagnostics: [] };
    },
  }) });
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  assert.equal(pulls, 1);
  shared.fields.push(["cycle", shared]);
  const invalid = host.analyzeHostProgram({ ...input, snapshot: { ...snapshot,
    get source() { assert.fail("An invalid option has its own cause; it must not read a source key."); },
  } });
  assert.equal(invalid.kind, "refused");
  assert.equal(invalid.diagnostics[0].code.rendered, "TSONIC_PROJECT_SNAPSHOT_INVALID");
  assert.match(invalid.diagnostics[0].message, /cyclic target options/u);
  const denied = host.compilePreparedTarget({ limits: input.limits, selection: snapshot.selection,
    get targetModule() { assert.fail("An invalid option must not ask for a resource-limit key."); },
  }, { get package() { assert.fail("Invalid options read the package."); }, withSession: () => assert.fail("The invalid selection opened a session.") });
  assert.deepEqual(denied.diagnostics, invalid.diagnostics);
  const invalidFacts = host.compilePreparedTarget({ ...requestFor(input), source: {
    externalEntries: input.snapshot.contributions.externalEntries,
    get input() { assert.fail("An invalid native-facts record must not open the prepared source."); },
  } }, { package: input.snapshot.source.input.packages.rootPackage, capabilityModules: [], withSession: (_, compile) => compile({
    supplySource: () => ok({ declarations: [], contributions: input.snapshot.contributions, nativeFacts: null,
      get extensions() { assert.fail("Invalid native facts opened the checker table."); },
    }), handoff: () => assert.fail("Invalid native facts reached the emitter."),
  }) });
  assert.equal(invalidFacts.kind, "refused");
  assert.equal(invalidFacts.diagnostics[0].message, "Invalid project snapshot: configuration record.");
});

test("Host mounts only the selected package's declarations before preparing the captured project", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal",
    "type Selected = PackFlag; export function echo(value: boolean): boolean { return value; }", ["echo"]);
  const request = requestFor(input);
  const artifacts = { artifacts: [], roots: [], contracts: [] };
  let reads = 0;
  const declaration = { fileName: "pack-flags.d.ts", get text() {
    reads += 1;
    return "type PackFlag = boolean;";
  } };
  let handoffs = 0;
  function compile(declarations, captured = request) {
    return host.compilePreparedTarget(captured, { package: request.targetModule, capabilityModules: [],
      withSession: (_, use) => use({ supplySource: () => ok(suppliedBy(input, declarations)), handoff(program) {
        handoffs += 1;
        assert.ok(program.index.modules.some(row => row.package === request.targetModule &&
          row.module === fixture.moduleOf(request.targetModule, declaration.fileName)));
        return ok(artifacts);
      } }) });
  }
  assert.deepEqual(compile([]).diagnostics.map(row => row.code.rendered), ["TS2304"]);
  const accepted = compile([declaration]);
  assert.equal(accepted.kind, "ok", accepted.diagnostics[0]?.message);
  assert.equal(accepted.value === artifacts, true);
  assert.equal(reads, 1);
  assert.equal(handoffs, 1);
  const duplicate = compile([declaration, { fileName: declaration.fileName,
    get text() { assert.fail("A duplicate declaration reopened its text."); } }]);
  assert.equal(duplicate.kind, "refused");
  assert.match(duplicate.diagnostics[0].message, /target declaration would replace a captured file/u);
  const escaping = compile([{ fileName: "../pack-flags.d.ts",
    get text() { assert.fail("An escaping declaration reached its text."); } }]);
  assert.equal(escaping.kind, "refused");
  assert.match(escaping.diagnostics[0].message, /target declaration filename/u);
  const project = request.source;
  const reversed = { ...request, source: { ...project, input: { ...project.input,
    packages: { ...project.input.packages, files: [...project.input.packages.files].reverse() } } } };
  const invalid = compile([declaration], reversed);
  assert.equal(invalid.kind, "refused");
  assert.match(invalid.diagnostics[0].message, /files-order/u);
  assert.equal(handoffs, 1);
});

test("target declaration mounting preserves the original paid prefix and never replaces captured files", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal");
  const request = requestFor(input);
  const project = request.source;
  const owner = request.targetModule;
  function mount(limits) {
    const events = [];
    const account = createAccount(limits);
    const declarations = ["second", "first"].map(name => ({
      get fileName() { events.push(`${name}/name`); return `${name}.d.ts`; },
      get text() { events.push(`${name}/text`); return `type ${name} = boolean;`; },
    }));
    const capture = selectionCapture(account);
    const result = capture.mount(project, owner, () => declarations);
    return { result, events, capture, account };
  }
  const full = mount(input.limits.dataflow);
  assert.equal(full.result.kind, "complete");
  assert.deepEqual(full.events, ["second/name", "second/text", "first/name", "first/text"]);
  assert.deepEqual(full.result.value.input.declarationModules.slice(-2),
    [fixture.moduleOf(owner, "first.d.ts"), fixture.moduleOf(owner, "second.d.ts")]);
  assert.deepEqual(project.input.declarationModules, []);
  const spent = InvocationAccount.stateOf(full.account);
  for (const [dimension, amount] of [["maximumWork", spent.work], ["maximumResultEntries", spent.entries]]) {
    let previous = 0;
    for (let maximum = 0; maximum < amount; maximum += 1) {
      const limited = mount({ ...input.limits.dataflow, [dimension]: maximum });
      assert.equal(limited.result.kind, "resource-limit", `${dimension}:${maximum}`);
      assert.equal(limited.result === accountFailure(limited.account), true);
      assert.ok(previous <= limited.events.length);
      previous = limited.events.length;
      assert.deepEqual(limited.events, full.events.slice(0, previous));
      const retry = limited.capture.mount(project, owner, () => assert.fail("A resource stop opened the declaration list again."));
      assert.equal(retry === limited.result, true);
    }
    assert.equal(mount({ ...input.limits.dataflow, [dimension]: amount }).result.kind, "complete");
  }
  const path = "/project/first.d.ts";
  const captured = { ...project, input: { ...project.input, packages: { ...project.input.packages,
    files: [...project.input.packages.files, { kind: "physical", path, realPath: path, text: "type first = number;" }] } } };
  const crossed = selectionCapture(createAccount(input.limits.dataflow)).mount(captured, owner, () => [{ fileName: "first.d.ts",
    get text() { assert.fail("The declaration would replace a physical input."); } }]);
  assert.equal(crossed.kind, "refused");
  assert.match(crossed.diagnostics[0].message, /target declaration would replace a captured file/u);
});

test("configuration capture pays both resource axes before pulling the next option or native fact", async () => {
  const fixture = await loadFrontFixture();
  const { snapshot } = analysisInput(fixture, "sdk-minimal");
  let meter;
  const order = [];
  const read = (label, value) => {
    const { work, entries } = InvocationAccount.stateOf(meter);
    order.push({ label, work, entries });
    return value;
  };
  const { selection, nativeFacts } = snapshot;
  const request = { ...snapshot, selection: { ...selection, target: { ...selection.target,
    options: { kind: "record", fields: [
      ["first", "one"],
      ["second", "two"],
    ].map(([key, value]) => Object.defineProperty([key, value], 1, { get: () => read(key, value) })) },
  } }, get nativeFacts() { return read("native facts", nativeFacts); } };
  meter = createAccount({ maximumWork: 1000000, maximumResultEntries: 1000000 });
  assert.equal(captureSelection(meter, request).kind, "complete");
  const { work, entries } = InvocationAccount.stateOf(meter);
  const paid = order.splice(0);
  assert.deepEqual(paid.map(row => row.label), ["first", "second", "native facts"]);
  for (const field of ["work", "entries"]) {
    for (const { [field]: frontier } of paid) {
      for (const cap of [frontier - 1, frontier]) {
        meter = createAccount({
          maximumWork: field === "work" ? cap : work,
          maximumResultEntries: field === "entries" ? cap : entries,
        });
        const result = captureSelection(meter, request);
        assert.equal(result.kind, "resource-limit");
        assert.equal(result.dimension, field === "work" ? "work" : "result-entries");
        assert.equal(captureSelection(meter, request) === result, true);
        assert.deepEqual(order.splice(0), paid.filter(row => row[field] <= cap));
      }
    }
  }
  meter = createAccount({ maximumWork: work, maximumResultEntries: entries });
  assert.equal(captureSelection(meter, request).kind, "complete");
  assert.deepEqual(order, paid);
});
