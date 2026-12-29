import { build } from "../cases/current.mjs";
import { projectOf } from "../cases/read.mjs";
import { compileClient, inlineDeclarations } from "../program/build.mjs";
import { isDeepStrictEqual } from "node:util";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { sources } from "../../bootstrap/sources.mjs";
import { checkTargetReads, targetSources } from "./target-reads.mjs";

function check(text, dependencies = []) {
    checkTargetReads(new Map([["emit/reader.ts", text], ...dependencies]));
}

test("the bootstrap includes every shared source that a target may import", () => {
    const roots = new Set(sources);
    assert.deepEqual(
        targetSources().filter(path => !roots.has(path)),
        [],
    );
});

test("part 24 accepts only installed native files for static relative dependencies", () => {
    mkdirSync(".temp", { recursive: true });
    const dir = mkdtempSync(".temp/target-reads-");
    const root = join(dir, "writer");
    mkdirSync(root);
    mkdirSync(join(root, "folder.cs"));
    for (const name of ["source.cs", "source.rs", "source.mojo", "internal.ts"]) {
        writeFileSync(join(root, name), "");
    }
    writeFileSync(join(dir, "outside.cs"), "");
    symlinkSync("../outside.cs", join(root, "outside.cs"));
    symlinkSync("internal.ts", join(root, "alias.cs"));
    const read = text => checkTargetReads(new Map([["emit/client.ts", text]]), root);
    read('import { C } from "../source.cs"; export { R } from "../source.rs"; import { M } from "../source.mojo";');
    for (const name of [
        "missing.cs",
        "missing.rs",
        "missing.mojo",
        "missing.ts",
        "missing.js",
        "folder.cs",
        "outside.cs",
        "../outside.cs",
        "alias.cs",
    ]) {
        assert.throws(() => read('import { C } from "../' + name + '";'), /unresolved dependency/);
    }
    assert.throws(() => read('import("../source.cs");'), /unresolved dependency/);
    assert.throws(() => read('require("../source.rs");'), /unresolved dependency/);
});

test("part 24 permits reading the shared answers and writing target-owned data", () => {
    check(`
        import { Id } from "@base/identity/id";
        import type { Verified as Checked, Verified } from "@core/bodies/verified";
        import type { OperationRow } from "@core/operations/operation";
        import type { TypeId } from "@types/rows/type-rows";
        import type { Program } from "@program/rows/program";
        import type { SlotAccess } from "@program/reads/slot-access";
        import type { Supply } from "@program/targets/supply";
        import type { LoanFlow } from "@program/loans/flow";
        import { identifierStart } from "@syntax/tokens/characters";
        export function read(body: Checked, p: Program, t: TypeId, links: Supply, slots: SlotAccess, flow: LoanFlow) {
            const local = { rows: 0 };
            local.rows += 1;
            return body.reached(new Id<OperationRow>(0)) && p.copies(t) && !links.repeated(0) && identifierStart(65);
        }
    `);
});

test("the writer asks the selection about calls and release work without reading the underlying tables", () => {
    const reader = `
        import type { Selection } from "@program/targets/selection/selection";
        import type { TypeId } from "@types/rows/type-rows";
        function use(s: Selection, t: TypeId) { return s.indirectCaller(0) && s.endWork(t); }
    `;
    check(reader);
    assert.throws(() => check(reader.replace("s.endWork(t)", "s.ends.visible(t)")), /SelectedEnds.visible/);
    assert.throws(() => check(reader.replace("s.indirectCaller(0)", "s.dispatch.source(0)")), /Dispatch.source/);
});

test("a body supplies rows only to the checked operand reader", () => {
    const reader = `
        import type { Body } from "@core/bodies/body";
        import { argument as input } from "@program/rows/function-source";
        function use(body: Body, call) { return input(body.rows, call, 0); }
    `;
    check(reader);
    assert.throws(() => check(reader.replace("input(body.rows, call, 0)", "body.rows")), /Body.rows/);
    assert.throws(
        () =>
            check(
                reader.replace("input(body.rows", "argument(body.rows") +
                    "function argument(rows, call, slot) { return rows; }",
            ),
        /Body.rows/,
    );
});

test("a writer can read the selected job target and cannot change it", () => {
    const reader = `
        import type { DemandIndex } from "@program/rows/demand";
        import type { Call } from "@core/operations/call";
        import type { OperationId } from "@core/operations/operation";
        function selected(index: DemandIndex, id: OperationId, call: Call) {
            return index.target(0, id, call);
        }
    `;
    check(reader);
    check(reader.replace("index.target", "index.call"));
    assert.throws(() => check(reader.replace("index.target", "index.choose")), /DemandIndex.choose/);
});

test("the writer reads selected invocations and job sources through their public owners", () => {
    const reader = `
        import type { Supplier } from "@program/targets/suppliers";
        import type { Reached } from "@program/targets/callers";
        import type { CallbackExecutor } from "@source/facts";
        import { cloneOf, validMachineShape, validWord } from "@core/operations/machine";
        function read(job: Supplier, uses: Reached, mode: CallbackExecutor, type, id) {
            return [job.source, job.value, job.operation, job.body, job.position,
                uses.any(), uses.body(0), uses.release(type), uses.value(type), uses.requirement(id), mode.fresh];
        }
    `;
    check(reader);
    assert.throws(() => check(reader.replace("job.source", "job.source = id")), /write to Supplier.source/);
    assert.throws(() => check(reader.replace("uses.value(type)", "uses.marks")), /unlisted member Reached.marks/);
    assert.throws(() => check(reader.replace("mode.fresh", "mode.fresh = false")), /write to CallbackExecutor.fresh/);
    assert.throws(() => check(reader.replace("targets/suppliers", "targets/selection/jobs")), /selection\/jobs/);
});

test("the writer reads provider bounds, exact suppliers and closed placement without constructing compiler facts", () => {
    const reader = `
        import type { Program } from "@program/rows/program";
        import type { Selection } from "@program/targets/selection/selection";
        import { Suppliers } from "@program/targets/suppliers";
        import { boundReceiver, type ParameterRule } from "@source/external";
        import type { TypeId } from "@types/rows/type-rows";
        import type { SlotId } from "@core/storage/slot";
        import { PackedProjection, PackedPlacement } from "@core/storage/packed";
        function use(p: Program, s: Selection, t: TypeId, input: ParameterRule, slot: SlotId) {
            const jobs = new Suppliers(p, s);
            const plan = p.packed(t);
            if (input.bound === null || !input.bound.same(boundReceiver) || plan === null) return false;
            const field = plan.field(0);
            const point = new PackedProjection(plan.alignment(), field.offset);
            return point.aligned(field.natural) && jobs.carriesJob(0, slot) && jobs.resolve(p, s, 0, slot) !== null;
        }
    `;
    check(reader);
    assert.throws(
        () => check(reader.replace("p.packed(t)", "new PackedPlacement(t, 1, 1, 0)")),
        /cannot construct PackedPlacement/,
    );
    assert.throws(() => check(reader.replace("jobs.resolve", "jobs.table.gather")), /unlisted member Suppliers.table/);
});

test("a foreign callback reads the checked choice of executor", () => {
    const reader = `
        import type { ParameterRule } from "@source/external";
        export function fresh(rule: ParameterRule): boolean {
            const executor = rule.executor;
            return executor !== null && executor.fresh;
        }
    `;
    check(reader);
    assert.throws(
        () => check(reader.replace("executor.fresh", "executor.other")),
        /unlisted member|unknown member|Property 'other'/,
    );
});

test("writers read the declared conditions of a thread promise, without the type bounds table", () => {
    const reader = `
        import type { Program } from "@program/rows/program";
        import type { TypeId } from "@types/rows/type-rows";
        import type { ThreadPromise } from "@types/formation/bounds";
        import { sendable } from "@names/declarations/standard";
        function condition(p: Program, t: TypeId) {
            const claim: ThreadPromise | null = p.threadPromise(t, sendable);
            if (claim === null || claim.count() === 0) return null;
            return claim.capability(0).send ? claim.parameter(0) : null;
        }
    `;
    check(reader);
    assert.throws(() => check(reader.replace("p.threadPromise(t, sendable)", "p.types.bounds.promise(t, sendable)")));
});

test("layout reads closed type arguments, integer spelling and a known external id", () => {
    const reader = `
        import type { Program } from "@program/rows/program";
        import type { TypeId } from "@types/rows/type-rows";
        import { whole } from "@types/domains/integers";
        import { externalOfTarget, type ValueTarget } from "@core/operations/call";
        function layout(p: Program, t: TypeId, call: ValueTarget, bits, domain) {
            if (p.types.open(t)) return null;
            const storage = p.types.carrier(t);
            if (storage !== null) return storage.element;
            if (p.types.applied(t)) return p.types.argumentCount(t);
            const id = externalOfTarget(call);
            if (id !== null) return id.position;
            return whole(bits, domain);
        }
    `;
    check(reader);
    assert.throws(() => check(reader.replace("whole", "digitsOf")), /digitsOf/);
    assert.throws(() => check(reader.replace("applied(t)", "actuals(t)")), /Types.actuals/);
});

test("a writer can look up the checked field position without replacing the lookup", () => {
    const reader = `
        import type { Program } from "@program/rows/program";
        import type { TypeId } from "@types/rows/type-rows";
        function position(program: Program, type: TypeId, name: string) {
            return program.types.fieldPosition(type, name);
        }
    `;
    check(reader);
    assert.throws(
        () => check(reader.replace("fieldPosition(type, name)", "fieldPosition = null")),
        /write to Types.fieldPosition/,
    );
});

test("a writer can query implicit copies and copied handles without changing the program", () => {
    const reader = `
        import type { Program } from "@program/rows/program";
        import { copiedHandle } from "@program/types/type-contents";
        import type { TypeId } from "@types/rows/type-rows";
        function implicitHandle(program: Program, type: TypeId) {
            return program.implicit(type) && copiedHandle(program, type);
        }
    `;
    check(reader);
    assert.throws(
        () => check(reader.replace("program.implicit(type)", "(program.implicit = null)")),
        /write to Program.implicit/,
    );
});

test("a writer can distinguish stored, pending and absent arguments without changing the evidence", () => {
    const reader = `
        import type { Program } from "@program/rows/program";
        import type { TypeId } from "@types/rows/type-rows";
        function stored(program: Program, type: TypeId) {
            const storage = program.types.hiddenArgument(type, 0);
            return storage !== null && storage.present() && (storage.stored() || storage.pending());
        }
    `;
    check(reader);
    assert.throws(() => check(reader.replace("storage.present()", "storage.same(storage)")), /HiddenStorage.same/);
    for (const method of ["present", "stored", "pending"]) {
        assert.throws(
            () => check(reader.replace("storage." + method + "()", "(storage." + method + " = null)")),
            new RegExp("write to HiddenStorage\\." + method),
        );
    }
});

test("candidate providers may index bodies without writing rows or building slot tables", () => {
    const reader = `
        import { BodyList, SlotSpace } from "@program/rows/body-list";
        import type { Program } from "@program/rows/program";
        export function candidates(program: Program) {
            const list = new BodyList(program);
    `;
    check(reader + "if (list.count) return list.code(program, 0); }");
    assert.throws(() => check(reader + "list.count = 0; }"), /write to BodyList.count/);
    assert.throws(() => check(reader + "return new SlotSpace(program, list); }"), /cannot construct SlotSpace/);
});

test("a writer cannot register a second route to a driver or a provider", () => {
    for (const name of ["providers", "executor", "wait", "failure"]) {
        assert.throws(() => check(`import { Providers } from "@program/targets/selection/${name}";`));
    }
});

test("a target reads the one machine order type", () => {
    check('import type { MemoryOrder } from "@types/builtins/orders";');
    assert.throws(() => check('import type { Order } from "@types/builtins/orders";'), /Order/);
});

test("part 24 follows type-only imports, relative dependencies and re-exports", () => {
    assert.throws(
        () =>
            check('import type { Result } from "./barrel.js";', [
                ["emit/barrel.ts", 'export { Facts as Result } from "@core/bodies/verified";'],
            ]),
        /Facts/,
    );
    assert.throws(
        () => check('import "./helper.js";', [["emit/helper.ts", 'export * from "@verify/checks/verify";']]),
        /verify\/checks\/verify/,
    );
    assert.throws(() => check('import type { ProgramRows } from "@program/rows/program";'), /ProgramRows/);
    assert.throws(() => check('import type { Invented } from "@program/targets/supply";'), /Invented/);
    assert.throws(() => check('type Proof = import("@verify/checks/verify").Result;'), /verify\/checks\/verify/);
});

test("part 24 denies private constructors, table access and changes through aliases", () => {
    const imports =
        'import { Verified as V } from "@core/bodies/verified"; import type { Program as P } from "@program/rows/program";';
    assert.throws(() => check(imports + "const A = V; new A();"), /construct.*Verified/);
    assert.throws(() => check(imports + "function f(p: P){const q=p; return q.rows;}"), /Program.rows/);
    assert.throws(() => check(imports + "function f(p: P){const { rows } = p; return rows;}"), /Program.rows/);
    assert.throws(() => check(imports + 'function f(p: P){return p["rows"];}'), /Program.rows/);
    assert.throws(() => check(imports + "function f(p: P){p.main = null;}"), /write/);
    assert.throws(() => check(imports + "function f(p: P){const v=p.main; if (v) v.position++;}"), /write/);
});

test("part 24 rejects release-list matching and missing required facts treated as false", () => {
    const reader = 'import type { Verified } from "@core/bodies/verified"; function read(body: Verified) {';
    assert.throws(() => check(reader + "return body.state;}"), /Verified.state/);
    assert.throws(() => check(reader + "return body.project;}"), /Verified.project/);
    assert.throws(() => check(reader + "return body.facts.lists.at(0) === body.facts.lists.at(1);}"), /Verified.facts/);
    assert.throws(() => check(reader + "const selected = body.reached(0); return selected ?? false;}"), /required/);
    assert.throws(() => check(reader + "return body?.reached(0) || false;}"), /required/);
    check(reader + "const flag = local(); return flag ?? false;} function local(){return true;}");
});

test("part 24 follows Tsonic type guards and keeps forbidden fields hidden after narrowing", () => {
    const guard = `
        import { is as matches, type borrow } from "@platform/core";
        import { Primitive, type Type } from "@types/rows/type-rows";
        import { opAdd, type NumericOperator } from "@syntax/tokens/operators";
        import { textOfType, textOfInstance } from "@program/types/type-text";
        import type { Types } from "@types/formation/formation";
        import type { TypeId } from "@types/rows/type-rows";
        function arms(types: Types, id: TypeId) { return types.alternativeCount(id); }
        function read(type: borrow<Type>, op: NumericOperator) {
            if (matches<Primitive>(type) && op.same(opAdd)) return type.`;
    check(guard + "domain; }");
    assert.throws(() => check(guard + "privateTable; }"), /Primitive.privateTable/);
    assert.throws(() => check('import { operatorSlot } from "@syntax/tokens/operators";'), /operatorSlot/);
    assert.throws(() => check('import { appliedText } from "@program/types/type-text";'), /appliedText/);
});

test("the command describes the installed libraries to a writer as read-only inputs", () => {
    const reader = `
        import { Library, type Question } from "@command/project/question";
        function first(q: Question): Library { return q.libraries[0]; }
        function label(row: Library): string { return row.instance + row.folder; }
    `;
    check(reader);
    assert.throws(
        () => check(reader.replace("row.instance + row.folder", 'row.folder = ""')),
        /write to Library.folder/,
    );
    assert.throws(() => check(reader.replace("q.libraries[0]", 'new Library("a", "b")')), /cannot construct Library/);
    assert.throws(() => check(reader.replace("q.libraries[0]", "q.libraries = []")), /write to Question.libraries/);
});

test("part 24 resolves shared command paths and distinguishes command inputs from construction", () => {
    check(`
        import { run } from "@command/run";
        import { cleaned, forward } from "@command/settings/paths";
        import type { Question, Use } from "@command/project/question";
        function first(q: Question): Use { return q.uses[0]; }
        function library(q: Question): boolean { return q.library; }
        function source(q: Question): string {
            const type = q.sourceType("pointer");
            return type.instance + type.module + type.exported;
        }
        function path(file: string) { return cleaned(forward(file)); }
        import type { Target } from "@command/target";
        import { quoted } from "@command/output/json";
        import { Answer } from "@command/project/answer";
        import { shift, opShiftLeft } from "@syntax/tokens/operators";
        function text(value: string) { return shift(opShiftLeft) && quoted(value); }
    `);
    assert.throws(
        () => check('import { Use } from "@command/project/question"; new Use("a", "b", "c", []);'),
        /cannot construct Use/,
    );
    assert.throws(
        () => check('import type { Use } from "@command/project/question"; function edit(u: Use) { u.folder = ""; }'),
        /write to Use.folder/,
    );
    assert.throws(
        () =>
            check(
                'import type { Question } from "@command/project/question"; function edit(q: Question) { q.library = true; }',
            ),
        /write to Question.library/,
    );
    assert.throws(
        () => check('import { SourceType } from "@command/project/question"; new SourceType("a", "b", "c");'),
        /cannot construct SourceType/,
    );
    assert.throws(
        () =>
            check(
                'import type { SourceType } from "@command/project/question"; function edit(t: SourceType) { t.instance = ""; }',
            ),
        /write to SourceType.instance/,
    );
    assert.throws(() => check('import { replaced } from "@command/settings/paths";'), /paths.replaced/);
    assert.throws(() => check('import { allow } from "@command/project/answer";'), /answer.allow/);
});

test("part 24 exposes the variants of departures and deliveries without their constructors", () => {
    const reads = `
        import { Normal, Returning, Raising, Breaking, Continuing, ClosingBody, Void, Value,
            type BlockId } from "@core/bodies/ways";
        import { First, Next, Completed, LoopBody, LoopStep, AfterLoop, Handler, Finalizer, Paused, ResumeWaiting, Caller,
            CallerError, Closer, Stop, type Site, frameValue, frameError, frameRequest, frameExhausted, FirstStore, Conditional,
            Occupied, ifReady } from "@core/bodies/release";
        import type { Program } from "@program/rows/program";
        function first(p: Program, v: Verified) {
            const body = v.body;
            const op = body.row(body.operation(body.root, 0));
            const entry = p.entry(0);
            return v.start(v.at(v.boundaries(body.rootScope), 0));
        }
    `;
    check(reads);
    assert.throws(() => check(reads + "new Normal();"), /cannot construct Normal/);
});

test("targets enumerate operations and read uses without deriving flow from lexical order", () => {
    const imports = 'import { Outline } from "@program/rows/outline";';
    check(imports + "function f(o: Outline) { return o.count(); }");
    for (const name of ["following", "finalized"]) {
        assert.throws(() => check(imports + "function f(o: Outline) { return o." + name + "; }"), /Outline\./);
    }
    for (const name of ["Inputs", "SlotInput", "InputRun", "OperationInputs"]) {
        assert.throws(() => check("import { " + name + ' } from "@core/bodies/inputs";'), /inputs/);
    }
});

test("implicit core narrows the receiver on the surviving branch", () => {
    check(`
        import { FieldStep, type Step } from "@core/storage/place";
        function index(step: borrow<Step>): uint32 | null {
            if (!is<FieldStep>(step)) return null;
            return step.position;
        }
    `);
});

test("structurally similar shared variants keep distinct identities across successive tests", () => {
    const reads = `
        import { is } from "@platform/core";
        import { type Exit, BreakExit, ContinueExit } from "@core/operations/control";
        import { type Constant, ScalarConstant, AbsentConstant } from "@core/storage/constant";
        import { type Compute, Not, Convert } from "@core/operations/compute";
        function loop(exit: Exit) {
            if (is<BreakExit>(exit)) return exit.loop;
            if (is<ContinueExit>(exit)) return exit.loop;
        }
        function type(c: Constant) {
            if (is<ScalarConstant>(c)) return c.type;
            if (is<AbsentConstant>(c)) return c.type;
        }
        function input(op: Compute) {
            if (is<Not>(op)) return op.operand;
            if (is<Convert>(op)) return op.operand;
        }
    `;
    check(reads);
    assert.throws(() => check(reads.replace("return exit.loop;", "return exit.error;")), /BreakExit.error/);
});

test("the target may report a shared refusal without changing any of its fields", () => {
    const reader = `import type { Refusal } from "@program/targets/refusal";
        function report(reason: Refusal) {
            return [reason.code, reason.message, reason.site, reason.related];
        }`;
    check(reader);
    for (const key of ["code", "message", "site", "related"]) {
        assert.throws(
            () => check(reader.replace("reason." + key, "(reason." + key + " = null)")),
            new RegExp("write to Refusal\\." + key),
        );
    }
});

test("the target may initialize a fresh refusal but cannot overwrite shared input", () => {
    const lead = `import { Refusal } from "@program/targets/refusal";
        function make(other: Refusal) {
            let refusal = new Refusal("JS", "unsupported", null); `;
    check(lead + "refusal.related = null; }");
    for (const line of [
        "other.related = null;",
        "refusal = other; refusal.related = null;",
        "let alias = other; alias.related = null;",
        "refusal.code = 'x';",
    ]) {
        assert.throws(() => check(lead + line + "}"), /write to Refusal/);
    }
});

test("part 24 permits querying operand slots without constructing new uses", () => {
    check(`
        import type { Verified, Use } from "@core/bodies/verified";
        import { base, whole } from "@program/reads/slot-access";
        function input(code: Verified, use: Use) {
            return whole(code.body, use.subject) ?? base(code.body, use.subject);
        }
    `);
    assert.throws(() => check('import { Use } from "@core/bodies/verified"; new Use();'), /cannot construct Use/);
});

test("part 24 permits the selected kernel plan and loan nodes only for reading", () => {
    const imports = 'import type { Selection, SelectedKernels } from "@program/targets/selection/selection";';
    check(
        imports +
            `
        function launch(k: SelectedKernels) { return [k.hosts, k.devices, k.launches]; }
        function leaves(s: Selection, p, b, id) {
            const nodes = s.loans.nodes;
            return [s.kernels.hosts, nodes.count(), nodes.outside, nodes.slots.result(p, s.bodies, b),
                nodes.field(id), nodes.constant(id)];
        }`,
    );
    const reader = body => check(imports + "function change(s: Selection) { " + body + " }");
    assert.throws(() => reader("s.kernels.hosts = s.kernels.devices;"), /write to SelectedKernels.hosts/);
    assert.throws(() => reader("s.loans.nodes.outside = 1;"), /write to LoanNodes.outside/);
    assert.throws(() => reader("s.loans.nodes.reserve(1);"), /LoanNodes.reserve/);
    assert.throws(() => check(imports + "new SelectedKernels();"), /construct.*SelectedKernels/);
    assert.throws(
        () => check('import { collectDemand } from "@program/targets/selection/demand";'),
        /selection\/demand/,
    );
    assert.throws(() => check('import { LoanNodes } from "@program/loans/nodes";'), /LoanNodes/);
});

test("reader and output utilities belong to the target command alone", () => {
    const reader = `
        import type { Constant } from "@command/project/answer";
        import { ListValue, TextValue, WordValue } from "@command/package/metadata";
        import { realFolder } from "@command/package/sources";
        import { input as bytes } from "@mojo/bytes";
    `;
    const command = text => checkTargetReads(new Map([["command/reader.mojo.ts", text]]));
    command(reader);
    assert.throws(() => checkTargetReads(new Map([["command/other.ts", reader]])), /mojo\/bytes.input/);
    assert.throws(
        () => check(reader),
        error =>
            ["Constant", "ListValue", "TextValue", "WordValue", "realFolder", "mojo/bytes.input"].every(name =>
                error.message.includes(name),
            ),
    );
    assert.throws(() => command('export { realFolder } from "@command/package/sources";'), /sources.realFolder/);
    assert.throws(() => command('import { other } from "@mojo/bytes";'), /bytes.other/);
    assert.throws(() => command('import { programModules } from "@index";'), /index.programModules/);
});

test("only the command can import the native slot convention through the project interface", () => {
    const read = text => checkTargetReads(new Map([["command/target.ts", text]]));
    const slots = 'import type { NativeSlots } from "@index";';
    read(slots);
    assert.throws(() => check(slots), /index.NativeSlots/);
    assert.throws(() => read('export type { NativeSlots } from "@index";'), /index.NativeSlots/);
    assert.throws(() => read('import { nativeSlots } from "@index";'), /index.nativeSlots/);
});

test("a writer uses the native slot convention through its receiver and key queries", () => {
    const source = `
        import { NativeSlots, type Category } from "@source/facts";
        import type { Types } from "@types/formation/formation";
        import type { TypeId } from "@types/rows/type-rows";
        import type { ResultMode } from "@types/rows/origins";
        const slots = new NativeSlots(true, false, true, true);
    `;
    check(
        source +
            `function read(types: Types, type: TypeId, mode: ResultMode, category: Category) {
        return slots.explicitReceiver(category, null) || types.nativeKey(type, mode, slots);
    }`,
    );
    assert.throws(() => check(source + "function read() { return slots.mutable; }"), /NativeSlots.mutable/);
});

test("part 24 exposes the checked origin of each entry for reading only", () => {
    const imports =
        'import type { Program } from "@program/rows/program"; import type { Entry } from "@program/targets/selection/selection";';
    check(imports + "function read(p: Program, e: Entry) {return [p.site(e.origin), p.site(p.entry(0).origin)];}");
    assert.throws(
        () => check(imports + "function write(p: Program, e: Entry) {e.origin = p.entry(0).origin;}"),
        /write/,
    );
});

test("a writer reads the source coordinates and selected report without changing either", () => {
    const imports =
        'import type { SourceSite } from "@program/targets/refusal"; import type { Selection } from "@program/targets/selection/selection";';
    check(
        imports +
            "function read(s: SourceSite, t: Selection) { return [s.source, s.instance, s.start, t.driver.report]; }",
    );
    assert.throws(() => check(imports + "function write(s: SourceSite) { s.start = 0; }"), /write/);
    assert.throws(() => check(imports + "function write(t: Selection) { t.driver.report = null; }"), /write/);
});

test("a target reads the selected duty without recomputing it from shared seeds", () => {
    const imports =
        'import type { Selection } from "@program/targets/selection/selection"; import type { TypeId } from "@types/rows/type-rows";';
    check(imports + "function read(s: Selection, t: TypeId) {return s.hasDuty(t);}");
    assert.throws(
        () => check(imports + "function f(s: Selection, t: TypeId) {return s.contents.directDuty(t);}"),
        /directDuty/,
    );
    assert.throws(() => check(imports + "function f(s: Selection) {return s.index.ownsDelivery;}"), /ownsDelivery/);
});

test("a target can reuse the outline of the contained loop only for reading", () => {
    const imports =
        'import type { Frames } from "@program/targets/control/frames"; import type { Stays } from "@program/targets/control/stays"; import type { OperationId } from "@core/operations/operation";';
    check(imports + "function read(f: Frames, call: OperationId) { return f.traversal(0, call, false); }");
    check(
        imports +
            "function round(f: Frames, loop: OperationId) { return f.walk(0, loop, true) && f.relay(0, loop) !== null; }",
    );
    check(
        imports + "function under(s: Stays, loop: OperationId, id: OperationId) {return s.outline.contains(loop, id);}",
    );
    assert.throws(() => check(imports + "function f(s: Stays) {s.outline = s.outline;}"), /write/);
});

test("targets read outside crossings from the selection and cannot construct another analysis", () => {
    const imports = `
        import type { Selection } from "@program/targets/selection/selection";
        import type { Program } from "@program/rows/program";
        import type { TypeId } from "@types/rows/type-rows";
        import { Outside as Boundary } from "@program/types/outside";
    `;
    check(
        imports +
            "function read(s: Selection, t: TypeId) { const b: Boundary = s.outside; return b.gives(t) || b.crosses(t); }",
    );
    assert.throws(
        () =>
            check(
                imports +
                    "function f(s: Selection, p: Program) { return new Boundary(p, s.bodies, s.contents, s.index); }",
            ),
        /cannot construct Outside/,
    );
    assert.throws(() => check(imports + "const Make = Boundary; new Make();"), /cannot construct Outside/);
    assert.throws(() => check(imports + "function f(s: Selection) { s.outside = s.outside; }"), /write/);
});

test("a target can distinguish all checked end kinds but cannot create an answer", () => {
    const imports = `
        import { is } from "@platform/core";
        import type { Program } from "@program/rows/program";
        import type { TypeId } from "@types/rows/type-rows";
        import { type EndKind, NoEnd, Storage, Cleanup } from "@core/storage/layout";
    `;
    check(
        imports +
            `
        function read(p: Program, t: TypeId) {
            const end: EndKind = p.cleanup(t);
            if (is<NoEnd>(end)) return 0;
            if (is<Storage>(end)) return 1;
            if (is<Cleanup>(end)) return 2;
        }
    `,
    );
    for (const kind of ["NoEnd", "Storage", "Cleanup"]) {
        assert.throws(() => check(imports + `new ${kind}();`), /cannot construct/);
    }
});

test("a target sees the exact demand, origin and receiver on a checked interface", async () => {
    const api = await compileClient("test/program/entry/native.tsonic.ts", { roots: ["src/index.ts"] });
    const source = `
import { attr, native } from "lang:attributes";
attr(native({ thread: "any", requires: "nothing", fails: false }));
declare function readPort(): int32;
interface Channel {
    borrowAt(first: int32, second: int32): borrow<int32, second>;
    update(this: mut<this>, next: int32): void;
}
export function run(link: Channel): int32 { return readPort(); }
export function idle(): int32 { return 0; }`;
    const { program, diagnostics } = api.checkSource(build(api, projectOf({ source, library: true })));
    assert.deepEqual(
        diagnostics.map(d => d.code),
        [],
    );
    assert.ok(program);
    const types = Array.from({ length: api.typeCount(program) }, (_, i) => api.typeText(program, i));
    const channel = types.indexOf("Channel");
    assert.ok(channel >= 0);
    const uses = api.usesExternal(program, api.callers(program), "readPort");
    const demand = Array.from({ length: api.bodyCount(program) }, (_, i) => i)
        .filter(i => api.bodyReaches(uses, i))
        .map(i => api.bodyText(program, i));
    const expected = { demand: ["run"], origin: 1, mutable: true };
    const actual = {
        demand,
        origin: api.loanOrigin(program, channel, 0),
        mutable: api.mutableReceiver(program, channel, 1),
    };
    const differences = row => Object.keys(expected).filter(key => !isDeepStrictEqual(row[key], actual[key]));
    assert.deepEqual(differences(expected), []);
    for (const [key, wrong] of [
        ["demand", []],
        ["origin", 0],
        ["mutable", false],
    ]) {
        assert.deepEqual(differences({ ...expected, [key]: wrong }), [key]);
    }
});

test("the native reader refuses to lose a condition when an implementation is bound", async () => {
    const { describe } = await import("../../bootstrap/statements.mjs");
    const api = await import("@tsonic/host");
    const check = condition => {
        const source = `import { access as provider } from "./driver.rs";
import { attr, native } from "lang:attributes";
attr(native({ binds: provider, thread: "any"${condition} }));
export declare function acquire(): uint32;`;
        const project = build(api, projectOf({ source, library: true }));
        api.nativeEnding(project, ".rs");
        api.mapModule(project, "app", "./driver.rs", "driver", "native");
        describe(api, project, {
            instance: "driver",
            module: "native",
            native: "driver.rs",
            content: "1",
            items: [
                {
                    id: "access",
                    name: "access",
                    text: "export declare function access(): uint32;",
                    facts: { thread: "any", requires: { text: "hold the lease" } },
                },
            ],
        });
        return api.checkSource(project);
    };
    const complete = check(', requires: { text: "hold the lease" }');
    assert.ok(complete.program, JSON.stringify(complete.diagnostics));
    const missing = check("");
    assert.equal(missing.program, null);
    assert.deepEqual(
        missing.diagnostics.map(row => row.code),
        ["EXTERNAL02"],
    );
});

test("a second supplier for the same selected native declaration is a duplicate link", async () => {
    const api = await compileClient("test/program/ownership/ways.tsonic.ts", { roots: ["src/index.ts"] });
    const declaration = "export declare function sample(): int32;";
    const native = inlineDeclarations(declaration, [
        { name: "sample", facts: { fails: false, thread: "any", requires: "nothing" } },
    ]);
    const modules = [
        {
            instance: "app",
            module: "entry",
            logical: "entry.ts",
            text: 'import { sample } from "./native"; export function run(): int32 { return sample(); }',
        },
        { instance: "app", module: "native.ts", text: native },
    ];
    const { program, diagnostics } = api.checkSource(build(api, projectOf({ modules, library: true })));
    assert.deepEqual(
        diagnostics.map(row => row.code),
        [],
    );
    assert.equal(api.externalCount(program), 1);
    const id = "source:app/native.ts#" + native.indexOf("export declare function sample");
    const links = api.links();
    api.addLink(links, id);
    const one = api.supply(program, links);
    assert.equal(api.linkAt(one, 0), 0);
    assert.equal(api.linkedTwice(one, 0), false);
    api.addLink(links, id);
    assert.equal(api.linkedTwice(api.supply(program, links), 0), true);
});

test("a writer can read the owning action and role but cannot ask a different case for its payload", () => {
    const reader = `
        import { roleTaskSuspend, type RuntimeRole } from "@source/facts";
        import { type Carrier, carrierWord } from "@types/rows/carrier";
        import type { Run, BodyPool } from "@core/storage/run";
        import type { Taken } from "@core/storage/place";
        import { type MachineTarget, type Atomic, type ListAction, type CompareExchange, type Resize, type ReplaceValue, listPush, successOrder } from "@core/operations/machine";
        function use(target: MachineTarget, atomic: Atomic, list: ListAction, exchange: CompareExchange, resize: Resize,
                     replacement: ReplaceValue, role: RuntimeRole | null, word: Carrier, inputs: Run<Taken, BodyPool>) {
            const selected = roleTaskSuspend.same(role) && word.kind.same(carrierWord);
            const order = successOrder(exchange);
            const push = listPush.same(list.action);
            return [exchange.failure, resize.clone, replacement.view, inputs.count, target.type, atomic.action];
        }
    `;
    check(reader);
    for (const [field, wrong, diagnosis] of [
        ["exchange.failure", "atomic.failure", /unknown member Atomic.failure/],
        ["resize.clone", "list.clone", /unknown member ListAction.clone/],
        ["replacement.view", "target.view", /unknown member MachineTarget.view/],
    ]) {
        assert.throws(() => check(reader.replace(field, wrong)), diagnosis);
    }
});

test("the static compiler build inputs stay outside writers and commands", () => {
    const read = (name, code) => checkTargetReads(new Map([[name, code]]));
    const valid = 'import { compilerEntries, frontendEntries, state, loadCompiler } from "@tsonic/host/build";';
    read("build/command.mjs", valid);
    assert.throws(() => read("command/main.mjs", 'import {frontendEntries} from "@tsonic/host/build";'), /unlisted/);
    for (const file of ["command/reader.mjs", "src/emit.ts", "build/emit.ts"]) {
        assert.throws(() => read(file, valid), /unlisted/);
    }
    assert.throws(() => read("build/a.mjs", valid.replace("state,", "compileClient,")), /unlisted/);
    assert.throws(() => read("build/a.mjs", valid.replace("import", "export")), /unlisted/);
    assert.throws(() => read("build/a.mjs", 'import("@tsonic/host/build");'), /named imports required/);
});
