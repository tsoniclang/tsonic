import { supplierReads } from "./target-reads.suppliers.mjs";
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
    const missing = targetSources().filter(path => !roots.has(path));
    assert.deepEqual(missing, []);
});

test("writers read a checked definition family without its proof rows", () => {
    check(`
        import { Definitions } from "@program/targets/definitions";
        import type { Requirements } from "@program/targets/needs/carry";
        import { WrittenDefinitions } from "@program/targets/needs/supply";
        import type { Program } from "@program/rows/program";
        import type { Selection } from "@program/targets/publication/select";
        import { Variable } from "@types/rows/type-rows";
        import { is } from "@platform/core";
        import type { RequirementKey } from "@core/storage/key";
        import type { SelectedBody } from "@program/targets/control/bodies";
        function constraint(program: Program, defs: Definitions, body: SelectedBody, id, n) {
            if (n >= body.expressionCount()) return null;
            const key: RequirementKey | null = defs.requirement(id, body.expressionRef(n));
            return key === null ? null : [key.owner, key.contract, program.name(key.member), key.signature, key.actuals];
        }
        function binder(program: Program, defs: Definitions, id, ref) {
            const type = defs.binding(id, ref);
            if (type === null) return null;
            const shape = program.types.at(type).shape;
            return is<Variable>(shape) && !shape.asked ? [shape.declaration.position, shape.position] : null;
        }
        function group(program: Program, selected: Selection, requirements: Requirements, id, closed, member) {
            const definitions = new Definitions(program, selected);
            const groups = requirements.groups();
            const written = new WrittenDefinitions(program, selected, requirements);
            const sites = definitions.operations(id);
            const open = definitions.union(closed);
            const arm = open === null ? null : definitions.arm(open, member);
            return [groups.body(id), written.at(id).body, arm, groups.type(closed),
                    sites.ends, sites.copies, sites.comparisons, sites.calls];
        }
    `);
    const needs = 'import type { Needs } from "@program/targets/needs/sites"; declare const needs: Needs;';
    check(needs + "needs.count();");
    const questions =
        'import { Members, type MemberForms } from "@program/targets/needs/members"; declare const forms: MemberForms;';
    check(questions + "const q = new Members(program,table,forms); q.at(0).word; q.answers(0); q.providers(0);");
    check(questions + "class Target implements MemberForms { asks() { return true; } bounded() { return false; } }");
    assert.throws(() => check(questions + "class Derived extends MemberForms {}"), /cannot construct MemberForms/);
    assert.throws(() => check(questions + "new MemberForms();"), /cannot construct MemberForms/);
    assert.throws(() => check(questions + "const q = new Members(program,table,forms); q.entries;"), /unlisted member/);
    assert.throws(() => check(needs + "needs.written;"), /unlisted member/);
    const requirements =
        'import type { Requirements } from "@program/targets/needs/carry"; declare const table: Requirements;';
    const program = 'import type { Program } from "@program/rows/program"; declare const program: Program;';
    check(requirements + "table.functionBody(source); table.groups().instance(id); table.answers(need);");
    const coordinates = 'import { Site, Rule } from "@program/targets/needs/need";';
    check(coordinates + "new Site(path, point);");
    assert.throws(() => check(coordinates + 'new Rule("call");'), /cannot construct Rule/);
    check(program + "program.types.scalars(id); program.types.scalarBases(id);");
    const operation = 'import type { OpenForm } from "@types/builtins/open-numbers"; declare const op: OpenForm;';
    check(operation + 'if ("operator" in op) { op.operator; }');
    assert.throws(() => check(operation + 'if ("operator" in op) { op.name; }'), /unlisted member/);
    assert.throws(() => check('import { WrappingOperator } from "@names/declarations/core";'), /WrappingOperator/);
    assert.throws(() => check(requirements + "table.declared().written;"), /unlisted member/);
    for (const expr of [
        "program.types.scalars(id).bits",
        "program.types.scalarBases(id).bits",
        "program.types.scalars(id).joined(domain)",
    ]) {
        assert.throws(() => check(program + expr + ";"), /unlisted member/);
    }
    assert.throws(() => check('import { scalarChoices } from "@types/formation/scalar-choices";'), /scalar-choices/);
    for (const expr of ["table.events()", "table.loans()", "table.terms().prepare(program)", "table.groups().list"]) {
        assert.throws(() => check(requirements + expr + ";"), /unlisted member/);
    }
    assert.throws(() => check('import { Representatives } from "@program/targets/definitions";'));
    assert.throws(() => check('import { OperationSites } from "@program/targets/definitions";'));
    assert.throws(() => check('import { Comparison } from "@program/targets/comparison";'));
    const arm = 'import type { ArmPath } from "@program/targets/control/events"; declare const a: ArmPath;';
    check(arm + "a.type;");
    assert.throws(() => check(arm + "a.templateStep;"), /unlisted member ArmPath.templateStep/);
    assert.throws(
        () => check('import { ExpressionRef } from "@core/bodies/structure"; new ExpressionRef(owner, 0);'),
        /cannot construct ExpressionRef/,
    );
    assert.throws(
        () => check('import { Variable } from "@types/rows/type-rows"; const v = new Variable(d, 0, false);'),
        /cannot construct Variable/,
    );
});

test("writers can read the rename flag and style the selected local spelling", () => {
    const read = `
        import { pascalCase, camelCase, snakeCase, upperSnakeCase } from "@base/text/name-style";
        import type { Program } from "@program/rows/program";
        function names(program: Program, from, origin) {
            const local = program.importName(from, origin);
            if (local === null) return null;
            const name = local.text;
            return [local.renamed, pascalCase(name), camelCase(name), snakeCase(name), upperSnakeCase(name)];
        }`;
    check(read);
    assert.throws(() => check(read.replace("local.renamed", "local.origin")), /unlisted member/);
});

test("writers can number collisions without importing the producer of suggestions", () => {
    check('import { numberedName } from "@base/text/digits";');
    const read = `
        import { type Suggestion, type ValueRole, indexRole, armNames, fieldNames, elementNames } from "@program/targets/selection/suggestions";
        function read(name: Suggestion, role: ValueRole) { role.names(name); indexRole.names(name);
            if (name.count() !== 0) return name.authored(0) ?? name.words(0);
        }`;
    check(read);
    assert.throws(() => check(read.replace("role.names(name)", "role.word")), /unlisted member/);
    assert.throws(() => check(read.replace("name.count()", "name.firstSuffix")), /unlisted member/);
    assert.throws(() => check('import { bindingName } from "@program/targets/selection/suggestions";'), /unlisted/);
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

test("a writer can query one selection and use the four reads of its selected body", () => {
    check(`
        import { Host } from "@program/targets/control/bodies";
        import type { Selection } from "@program/targets/publication/select";
        import type { BindingRef, ExpressionRef } from "@core/bodies/structure";
        function read(selection: Selection, binding: BindingRef, expression: ExpressionRef, retained) {
            const local = { rows: 0 };
            local.rows += 1;
            const body = selection.body(0, new Host());
            const statement = body.statement(body.root);
            const value = body.expression(expression);
            const storage = body.binding(binding).storage;
            return [body.cleanup(retained, null), statement.events, value.kind, storage.requiresBacking, storage.list];
        }
    `);
});

test("the closure identity supplies its environment without a body number", () => {
    check(`
        import type { ClosureId } from "@core/storage/key";
        import type { Selection } from "@program/targets/publication/select";
        function fields(selection: Selection, id: ClosureId) {
            return selection.environment(id);
        }
    `);
});

supplierReads(check);

test("a writer can compare residual cleanup after the first effective entry", () => {
    const reader = `
        import { sameResidual, type Cleanup } from "@program/targets/control/cleanup";
        import { EntryKey } from "@program/targets/control/events";
        import { is } from "@platform/core";
        function same(cleanup: Cleanup, left: EntryKey, right: EntryKey) {
            const a = cleanup.first(left);
            const b = cleanup.first(right);
            return is<EntryKey>(a) && is<EntryKey>(b) && sameResidual(cleanup, a.position, b.position);
        }
    `;
    check(reader);
    assert.throws(
        () => check(reader.replaceAll("sameResidual", "compatible")),
        /unlisted @program.*cleanup.compatible/,
    );
});

test("only the writer record permits marking handled signals", () => {
    const read = `
        import type {Event} from "@program/targets/control/events";
        import type {Cleanup, NativeGroup} from "@program/targets/control/cleanup";
        import type {StatementRef} from "@core/bodies/structure";
        import {Emission, SelectedBody, signalCompleted, signalReplacement, writtenSignal} from "@program/targets/control/bodies";
        function emit(body:SelectedBody,event:Event,group:NativeGroup,cleanup:Cleanup,id:StatementRef) {
            const record:Emission=body.emission(cleanup);
            const row = event.at(group.representative);
            const answer = signalCompleted.outcome(row);
            const replacing = signalReplacement.replacing();
            record.handle(event,group,signalReplacement,writtenSignal);
            record.labels(body,cleanup,id,0);
            record.check();
        }
    `;
    check(read);
    assert.throws(() => check(read + "new Emission();"), /cannot construct Emission/);
    assert.throws(() => check(read.replace("signalReplacement.replacing()", "signalReplacement.bit")), /Signal.bit/);
    assert.throws(() => check(read.replace("signalCompleted.outcome(row)", "signalCompleted.name")), /Signal.name/);
    assert.throws(() => check(read + "new NativeGroup();"), /cannot construct NativeGroup/);
    assert.throws(() => check(read.replace("record.check()", "record.masks")), /Emission.masks/);
    assert.throws(() => check(read.replace("record.labels(", "record.labelEvent(")), /Emission.labelEvent/);
    assert.throws(() => check(read.replace("record.check()", "record.handle=null")), /write to Emission.handle/);
    assert.throws(() => check(read.replace("record.check()", "record.labels=null")), /write to Emission.labels/);
});

test("selection answers calls and release work without a second derivation", () => {
    const reader = `
        import type { Selection } from "@program/targets/publication/select";
        import type { TypeId } from "@types/rows/type-rows";
        function use(s: Selection, t: TypeId) { return s.facts.indirectCaller(0) && s.facts.endWork(t); }
    `;
    check(reader);
    assert.throws(() => check(reader.replace("s.facts.endWork(t)", "s.facts.ends.spread(t)")), /SelectedEnds.spread/);
    assert.throws(
        () => check(reader.replace("s.facts.indirectCaller(0)", "s.facts.dispatch.source(0)")),
        /Dispatch.source/,
    );
});

test("callable suppliers and widening pairs keep the dispatch node numbers private", () => {
    const reader = `
        import type { Dispatch, CallableLink } from "@program/targets/selection/dispatch";
        import type { Selection } from "@program/targets/publication/select";
        function use(s: Selection) {
            const d: Dispatch = s.facts.dispatch;
            const link: CallableLink | null = d.callable(0);
            return [d.count(), link?.type, link?.supplier, d.callableCount(), d.supplierType(0), d.seenType(0),
                d.deliveryCount(), d.deliveryId(0), d.deliveryType(0), d.interfaceCount(), d.interfaceSupplier(0), d.interfaceSeen(0)];
        }
    `;
    check(reader);
    for (const member of ["source(0)", "target(0)", "nodes", "directClosure(0)", "supplies(0)"]) {
        assert.throws(() => check(reader.replace("d.count()", "d." + member)), /Dispatch\./);
    }
    assert.throws(() => check(reader + "new Dispatch();"), /cannot construct Dispatch/);
    assert.throws(() => check(reader + "new CallableLink();"), /cannot construct CallableLink/);
});

test("a writer reads only the selected narrowing decision and outcome through the expression", () => {
    const reader = `
        import type { Expression } from "@program/targets/control/bodies";
        function read(expression: Expression) {
            const proof = expression.narrowing;
            if (proof === null) return null;
            return [proof.decision, proof.decision.phase, proof.taken];
        }
    `;
    check(reader);
    assert.throws(() => check(reader.replace("proof.taken", "proof.source")), /Narrowing.source/);
    assert.throws(() => check(reader.replace("return [", "proof.taken = true; return [")), /write to Narrowing.taken/);
    assert.throws(() => check('import { Narrowing } from "@program/targets/control/bodies";'), /unlisted/);
});

test("writers can match external demands and use selected pattern and store operands", () => {
    const reader = `
        import { Supply } from "@program/targets/supply";
        import type { PatternDelivery, StoreOperand } from "@core/bodies/statements";
        function use(program, used, ids, delivery: PatternDelivery, operand: StoreOperand) {
            const supply = new Supply(program, used, ids);
            return [supply.at(0), supply.repeated(0), delivery.binding, delivery.staged, delivery.acquire,
                operand.saved, operand.old];
        }
    `;
    check(reader);
    assert.throws(() => check(reader.replace("supply.at", "supply.index")), /Supply.index/);
    assert.throws(() => check(reader + "new PatternDelivery();"), /cannot construct PatternDelivery/);
    assert.throws(() => check(reader + "new StoreOperand();"), /cannot construct StoreOperand/);
    assert.throws(() => check('import {Transfer} from "@program/targets/control/events";'), /unlisted/);
    assert.throws(() => check('import {Refusal} from "@program/rows/program";'), /unlisted/);
});

test("even a declared operand reader cannot receive a private body", () => {
    for (const path of [
        "core/bodies/body",
        "program/rows/function-source",
        "program/search/function-sources",
        "program/rows/operands",
        "program/reads/slot-access",
    ]) {
        assert.throws(() => check('import { argument as input } from "@' + path + '";'), /unlisted/);
    }
    const reader =
        'import type {Program} from "@program/rows/program"; function f(p:Program,id){return p.instance(id).code;}';
    assert.throws(() => check(reader), /Instance.code/);
    assert.throws(() => check(reader.replace("instance", "closure")), /Closure.code/);
});

test("an invocation supplies the chosen target and task obligations without proof positions", () => {
    const reader = `
        import type {Invocation} from "@program/targets/control/bodies";
        function read(call:Invocation){return [call.target,call.requiresExecutor,call.retainsTask,call.suppliers];}
    `;
    check(reader);
    assert.throws(
        () => check(reader.replace("call.target", "call.target = call.target")),
        /write to Invocation.target/,
    );
    assert.throws(() => check(reader.replace("call.target", "call.operation")), /Invocation.operation/);
});

test("the writer reads provider bounds, exact suppliers and closed placement without constructing compiler facts", () => {
    const reader = `
        import type { Program } from "@program/rows/program";
        import type { Selection } from "@program/targets/publication/select";
        import type { Invocation } from "@program/targets/control/bodies";
        import { boundReceiver, type ParameterRule } from "@source/external";
        import type { TypeId } from "@types/rows/type-rows";
        import { PackedProjection, PackedPlacement } from "@core/storage/packed";
        function use(p: Program, s: Selection, t: TypeId, input: ParameterRule, call: Invocation) {
            const plan = p.packed(t);
            if (input.bound === null || !input.bound.same(boundReceiver) || plan === null) return false;
            const field = plan.field(0);
            const point = new PackedProjection(plan.alignment(), field.offset);
            return point.aligned(field.natural) && call.suppliers !== null && s.facts.contents.hasExplicitHook(t);
        }
    `;
    check(reader);
    assert.throws(
        () => check(reader.replace("p.packed(t)", "new PackedPlacement(t, 1, 1, 0)")),
        /cannot construct PackedPlacement/,
    );
    assert.throws(() => check(reader.replace("call.suppliers", "call.table")), /Invocation.table/);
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
        import type { ExternalId } from "@core/storage/key";
        function layout(p: Program, t: TypeId, id: ExternalId | null, bits, domain) {
            if (p.types.open(t)) return null;
            const storage = p.types.carrier(t);
            if (storage !== null) return storage.element;
            if (p.types.applied(t)) return p.types.argumentCount(t);
            if (id !== null) return id.position;
            return whole(bits, domain);
        }
    `;
    check(reader);
    assert.throws(() => check(reader.replace("whole", "digitsOf")), /digitsOf/);
    assert.throws(() => check(reader.replace("applied(t)", "actuals(t)")), /Types.actuals/);
});

test("a writer reads constructor holes and computed inputs without forming a type", () => {
    const reader = `
        import type { Types } from "@types/formation/formation";
        import type { BoundEntry, Fields, TypeId } from "@types/rows/type-rows";
        import type { Needs } from "@program/targets/needs/sites";
        import type { Evaluations, EvaluationUse } from "@program/targets/needs/evaluations";
        function input(tuple: EvaluationUse) { return tuple.site; }
        import type { Computed } from "@program/targets/control/events";
        function read(types: Types, t: TypeId, fields: Fields, hole: BoundEntry, needs: Needs, value: Computed, rows: Evaluations) {
            const record = fields.record;
            const template = types.constructorInfo(t).template;
            const inputs = needs.inputs(value);
            const count = rows.count();
            return hole.depth === 0 ? hole.position : count;
        }
    `;
    check(reader);
    assert.throws(() => check(reader.replace("tuple.site", "(tuple.site = 1)")), /write to EvaluationUse.site/);
    assert.throws(() => check(reader.replace("fields.record", "(fields.record = t)")), /write to Fields.record/);
    assert.throws(() => check(reader.replace("constructorInfo(t)", "knownUnion(t)")), /Types.knownUnion/);
    assert.throws(() => check(reader.replace("hole.position", "(hole.position = 0)")), /write to BoundEntry.position/);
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

test("body numbers grant neither proof access nor a second slot space", () => {
    const imports = 'import type {BodyList} from "@program/rows/body-list";';
    const reader = imports + "function read(list:BodyList,id){return list.instance(id);}";
    check(reader);
    assert.throws(() => check(reader.replace("list.instance(id)", "list.code(id)")), /BodyList.code/);
    assert.throws(() => check(reader.replace("list.instance(id)", "list.count = 0")), /write to BodyList.count/);
    assert.throws(() => check(imports + "new BodyList();"), /cannot construct BodyList/);
    assert.throws(() => check(imports.replace("BodyList", "SlotSpace")), /SlotSpace/);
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
        'import { SelectedBody as V } from "@program/targets/control/bodies"; import type { Program as P } from "@program/rows/program";';
    assert.throws(() => check(imports + "const A = V; new A();"), /construct.*SelectedBody/);
    check(imports + "function f(p: P, id: never){return p.sourceOwner(id);}");
    check(imports + "function f(p: P, id: never){return p.hasEvidence(id) && p.contract(id);}");
    check(imports + "function f(p: P, owner: never){return p.cloneMethod(owner);}");
    assert.throws(() => check(imports + "function f(p: P){const q=p; return q.rows;}"), /Program.rows/);
    assert.throws(() => check(imports + "function f(p: P){const { rows } = p; return rows;}"), /Program.rows/);
    assert.throws(() => check(imports + 'function f(p: P){return p["rows"];}'), /Program.rows/);
    assert.throws(() => check(imports + "function f(p: P){p.main = null;}"), /write/);
    assert.throws(() => check(imports + "function f(p: P){const v=p.main; if (v) v.position++;}"), /write/);
});

test("a writer cannot recover proof tables or default missing answers to false", () => {
    const reader =
        'import type {SelectedBody} from "@program/targets/control/bodies";function read(body:SelectedBody){';
    for (const key of ["state", "project", "facts", "rows", "operations", "slots"]) {
        assert.throws(() => check(reader + "return body." + key + ";}"), new RegExp("SelectedBody[.]" + key));
    }
    assert.throws(() => check(reader + "const flag=body.canSuspend;return flag ?? false;}"), /required/);
    assert.throws(() => check(reader + "return body?.canSuspend || false;}"), /required/);
    check(reader + "const flag=local();return flag ?? false;}function local(){return true;}");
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

test("a writer reads published departures and deliveries without constructing them", () => {
    const reader = `
        import { Normal, ReturnResult, Raise, BreakTo, ContinueAt, Closing, CatchAt, FinalizeAt, Finish,
            ValueDelivery, ErrorDelivery, RequestDelivery, ExhaustedDelivery, type Departure } from "@program/targets/control/events";
        function first(exit: Departure){return [exit.pending.reason,exit.arrival,exit.continuation,exit.entry];}
    `;
    check(reader);
    assert.throws(() => check(reader + "new Normal();"), /cannot construct Normal/);
    assert.throws(() => check(reader.replace("exit.pending.reason", "exit.pending.source")), /Pending.source/);
});

test("the writer cannot enumerate proof operations or infer flow from their order", () => {
    for (const path of ["program/rows/outline", "program/rows/order", "core/bodies/inputs", "core/bodies/walk"]) {
        assert.throws(() => check('import { following } from "@' + path + '";'), /unlisted/);
    }
});

test("implicit core narrows the receiver on the surviving branch", () => {
    check(`
        import { FieldPath, type Component } from "@program/targets/control/events";
        function index(step: borrow<Component>): uint32 | null {
            if (!is<FieldPath>(step)) return null;
            return step.index;
        }
    `);
});

test("structurally similar shared variants keep distinct identities across successive tests", () => {
    const reads = `
        import { is } from "@platform/core";
        import { type Reason, BreakTo, ContinueAt } from "@program/targets/control/events";
        import { type Constant, ScalarConstant, AbsentConstant } from "@core/storage/constant";
        import { Negate, Cast } from "@core/bodies/expressions";
        function loop(exit: Reason) {
            if (is<BreakTo>(exit)) return exit.loop;
            if (is<ContinueAt>(exit)) return exit.loop;
        }
        function type(c: Constant) {
            if (is<ScalarConstant>(c)) return c.type;
            if (is<AbsentConstant>(c)) return c.type;
        }
        function input(op: Negate<number> | Cast<number>) {
            if (is<Negate<number>>(op)) return op.value;
            if (is<Cast<number>>(op)) return op.value;
        }
    `;
    check(reads);
    assert.throws(() => check(reads.replace("return exit.loop;", "return exit.error;")), /BreakTo.error/);
});

test("narrowing one kind of Id keeps other kinds distinct from the machine target", () => {
    const read = `
        import {is} from "@platform/core";
        import {Id} from "@base/identity/id";
        import type {ClosureKey, ExternalKey, InstanceKey} from "@core/storage/key";
        import {type Target, Callable, DispatchSlot} from "@program/targets/control/bodies";
        function method(target:Target) {
            if (is<DispatchSlot>(target)) return false;
            if (is<Callable>(target) || is<Id<ClosureKey>>(target)) return false;
            if (is<Id<ExternalKey>>(target)) return false;
            if (is<Id<InstanceKey>>(target)) return target.position === 0;
            return false;
        }
    `;
    check(read);
    assert.throws(() => check(read.replace("is<Id<InstanceKey>>(target)", "true")), /MachineTarget.position/);
});

test("writers compare selected points and locate a provider issue through the existing demand", () => {
    const read = `
        import {sameNode, samePoint, type Point} from "@core/bodies/structure";
        import type {Program} from "@program/rows/program";
        import type {Demand, Selection} from "@program/targets/publication/select";
        function issue(s:Selection, program:Program, demand:Demand, a:Point, b:Point) {
            if (samePoint(a,b) || sameNode(a.node,b.node)) return s.facts.providerIssue(program,demand,"unavailable");
            return null;
        }
    `;
    check(read);
    assert.throws(() => check(read.replace("type Point}", "type BodyStamps, type Point}")), /unlisted .*BodyStamps/);
    assert.throws(() => check(read.replace("s.facts.providerIssue", "s.facts.issue")), /Facts.issue/);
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

test("the body answers where a use lies without granting an operand reader", () => {
    const reader =
        'import {Use} from "@program/targets/control/events"; import type {SelectedBody} from "@program/targets/control/bodies"; ' +
        "function f(body:SelectedBody,use:Use){return [body.place(use),use.observe,use.access];}";
    check(reader);
    assert.throws(() => check(reader + "new Use();"), /cannot construct Use/);
    assert.throws(() => check(reader.replace("body.place(use)", "use.place")), /Use.place/);
});

test("kernel identities are closed and a writer cannot address a loan node", () => {
    const imports = 'import type {Selection,SelectedKernels} from "@program/targets/publication/select";';
    const reader = body => check(imports + "function read(s:Selection){" + body + "}");
    reader(
        "const k=s.facts.kernels;return [k.hosts,k.devices,k.launches,k.hostNumber(0),k.hostInstance(0),k.deviceNumber(0)];",
    );
    check(
        imports +
            `
        import type {DeviceEnvironment,DeviceCapture,DeviceSupplier} from "@program/targets/publication/select";
        function layout(s:Selection,p:DeviceSupplier) {
            const row:DeviceEnvironment=s.facts.kernels.environments[p.layout];
            const field:DeviceCapture=row.fields[0];
            return [row.closure,field.type,field.mode,field.layout,p.invocation];
        }`,
    );
    assert.throws(() => reader("return s.facts.kernels.layoutNumber(0);"), /SelectedKernels.layoutNumber/);
    reader("return s.facts.kernels.additionalHosts();");
    assert.throws(() => reader("return s.facts.kernels.includeHost(0,0,0);"), /SelectedKernels.includeHost/);
    assert.throws(() => reader("s.facts.kernels.hosts=s.facts.kernels.devices;"), /write to SelectedKernels.hosts/);
    assert.throws(() => reader("return s.facts.loans.nodes;"), /LoanFlow.nodes/);
    assert.throws(() => reader("s.facts.kernels.includeDevice(1);"), /SelectedKernels.includeDevice/);
    assert.throws(() => check(imports + "new SelectedKernels();"), /construct.*SelectedKernels/);
    assert.throws(() => check('import {collectDemand} from "@program/targets/selection/demand";'), /selection\/demand/);
    assert.throws(() => check('import {LoanNodes} from "@program/loans/nodes";'), /LoanNodes/);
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
        const slots = new NativeSlots(true, false, true, true, true);
    `;
    check(
        source +
            `function read(types: Types, type: TypeId, mode: ResultMode, category: Category) {
        return slots.explicitReceiver(category, null) || types.nativeKey(type, mode, slots);
    }`,
    );
    assert.throws(() => check(source + "function read() { return slots.mutable; }"), /NativeSlots.mutable/);
});

test("a target reads the physical kind without changing it or constructing refinements", () => {
    const source = `
        import type { Types } from "@types/formation/formation";
        import type { TypeId } from "@types/rows/type-rows";
        function layout(types: Types, id: TypeId) { return types.storageKind(id); }
    `;
    check(source);
    check(source.replace("storageKind", "representation"));
    assert.throws(
        () => check(source.replace("storageKind(id)", "representation = null")),
        /write to Types.representation/,
    );
    assert.throws(() => check(source.replace("storageKind", "baseOf")), /Types.baseOf/);
    assert.throws(() => check(source.replace("storageKind(id)", "storageKind = null")), /write to Types.storageKind/);
    assert.throws(() => check(source.replace("storageKind", "refined")), /Types.refined/);
    assert.throws(() => check(source.replace("storageKind(id)", "refinements")), /Types.refinements/);
});

test("part 24 exposes the checked origin of each entry for reading only", () => {
    const imports =
        'import type { Program } from "@program/rows/program"; import type { Entry } from "@program/targets/publication/select";';
    check(imports + "function read(p: Program, e: Entry) {return [p.site(e.origin), p.site(p.entry(0).origin)];}");
    assert.throws(
        () => check(imports + "function write(p: Program, e: Entry) {e.origin = p.entry(0).origin;}"),
        /write/,
    );
});

test("a writer reads the source coordinates and selected report without changing either", () => {
    const imports =
        'import type { SourceSite } from "@program/targets/refusal"; import type { Selection } from "@program/targets/publication/select";';
    check(
        imports +
            "function read(s: SourceSite, t: Selection) { return [s.source, s.instance, s.start, t.facts.driver.report]; }",
    );
    assert.throws(() => check(imports + "function write(s: SourceSite) { s.start = 0; }"), /write/);
    assert.throws(() => check(imports + "function write(t: Selection) { t.facts.driver.report = null; }"), /write/);
});

test("a target reads the selected duty without recomputing it from shared seeds", () => {
    const imports =
        'import type { Selection } from "@program/targets/publication/select"; import type { TypeId } from "@types/rows/type-rows";';
    check(imports + "function read(s: Selection, t: TypeId) {return s.facts.hasDuty(t);}");
    assert.throws(
        () => check(imports + "function f(s: Selection, t: TypeId) {return s.facts.contents.directDuty(t);}"),
        /directDuty/,
    );
    assert.throws(
        () => check(imports + "function f(s: Selection) {return s.facts.index.target;}"),
        /DemandIndex.target/,
    );
});

test("the binding exposes list requirements independently of lasting backing", () => {
    const reader = `
      import type {Binding} from "@program/targets/control/bodies";
      import type {TypeContents} from "@program/types/type-contents";
      function read(b:Binding, contents: TypeContents){
          const storage=b.storage;
          const needs=storage.list;
          if(needs===null)return storage.requiresBacking;
          return [needs.group,needs.lengthChange,needs.capacity,needs.readInput,needs.removal,needs.readProjection,
            needs.changeProjection,contents.hasExplicitHook(b.type),contents.hasRestrictedField(b.type)];
      }
    `;
    check(reader);
    assert.throws(() => check(reader.replace("needs.readInput", "needs.bits")), /StorageNeeds.bits/);
    assert.throws(() => check(reader.replace("storage.requiresBacking", "storage.requiresBacking=false")), /write/);
    check(reader.replace("contents.hasExplicitHook(b.type)", "contents.owned()"));
    assert.throws(
        () => check(reader.replace("contents.hasExplicitHook", "contents.ownedEdges")),
        /TypeContents.ownedEdges/,
    );
    assert.throws(() => check('import {storage} from "@program/targets/selection/storage";'), /unlisted/);
});

test("targets read outside crossings from the selection and cannot construct another analysis", () => {
    const imports = `
        import type { Selection } from "@program/targets/publication/select";
        import type { Program } from "@program/rows/program";
        import type { TypeId } from "@types/rows/type-rows";
        import { Outside as Boundary } from "@program/types/outside";
    `;
    check(
        imports +
            "function read(s: Selection, t: TypeId) { const b: Boundary = s.facts.outside; return b.gives(t) || b.crosses(t); }",
    );
    assert.throws(
        () =>
            check(
                imports +
                    "function f(s: Selection, p: Program) { return new Boundary(p, s.facts.bodies, s.facts.contents, s.facts.index); }",
            ),
        /cannot construct Outside/,
    );
    assert.throws(() => check(imports + "const Make = Boundary; new Make();"), /cannot construct Outside/);
    assert.throws(() => check(imports + "function f(s: Selection) { s.facts.outside = s.facts.outside; }"), /write/);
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
    const { assembly, diagnostics } = api.checkSource(build(api, projectOf({ source, library: true })));
    const program = assembly?.program ?? null;
    assert.deepEqual(
        diagnostics.map(d => d.code),
        [],
    );
    assert.ok(program);
    const types = Array.from({ length: api.typeCount(program) }, (_, i) => api.typeText(program, i));
    const channel = types.indexOf("Channel");
    assert.ok(channel >= 0);
    const uses = api.usesExternal(program, "readPort");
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
    assert.ok(complete.assembly?.program, JSON.stringify(complete.diagnostics));
    const missing = check("");
    assert.equal(missing.assembly, null);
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
    const { assembly, diagnostics } = api.checkSource(build(api, projectOf({ modules, library: true })));
    const program = assembly?.program ?? null;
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
        import { type MachineTarget, type Atomic, type ListAction, type CompareExchange, type Resize, type ReplaceValue, listPush, successOrder } from "@core/operations/machine";
        function use(target: MachineTarget, atomic: Atomic, list: ListAction, exchange: CompareExchange, resize: Resize,
                     replacement: ReplaceValue, role: RuntimeRole | null, word: Carrier) {
            const selected = roleTaskSuspend.same(role) && word.kind.same(carrierWord);
            const order = successOrder(exchange);
            const push = listPush.same(list.action);
            return [exchange.failure, resize.clone, replacement.view, target.type, atomic.action];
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

test("writers read source comments only through Program sites", () => {
    const imports = [
        'import type { Program, SourceSite } from "@program/rows/program";',
        'import type { SourceComment, CommentGroup } from "@program/rows/comments";',
    ].join("\n");
    check(
        imports +
            "function read(p: Program, s: SourceSite, c: SourceComment) { return [p.comments(s).items, p.comments(s).blankBefore, c.doc, c.trailing, c.lines]; }",
    );
    assert.throws(() => check(imports + "function read(g: CommentGroup) { return g.source; }"), /source/);
    assert.throws(() => check(imports + "function read(c: SourceComment) { return c.span; }"), /span/);
    assert.throws(() => check('import type { Comments } from "@program/rows/comments";'), /Comments/);
});
