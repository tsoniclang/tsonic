import { selectedFacts } from "../../program/selected-facts.tsonic.js";
import { Reports } from "../../../src/diagnostics/reports.js";
import { Closure } from "../../../src/names/bindings/closure.js";
import { Bindings, bindProject } from "../../../src/names/resolution/scopes.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../../../src/platform/core.js";
import type { InputBytes } from "../../../src/platform/input.js";
import { resolveHeaders } from "../../../src/signatures/headers/headers.js";
import { ArrowBodies, checkBody } from "../../../src/typing/bodies/check.js";
import { Unresolved } from "../../../src/typing/rows/returned.js";
import { Context, preparePrimitives, Unit } from "../../../src/typing/context/context.js";
import { Trials } from "../../../src/typing/context/trials.js";
import { SourceProject, type Progress } from "../../../src/project/project.js";
import { ModuleKey } from "../../../src/source/project.js";
import { SourceLimits, AnalysisLimits, EvaluationLimits } from "../../../src/source/limits.js";

function lastRoutine(bindings: Bindings): DeclarationId {
    for (let i = bindings.count(); i > 0; i -= 1) {
        const id = bindings.declarationAt(i - 1);
        const row = bindings.declaration(id);
        const data = bindings.syntax().production(row.definition);
        if (row.parent === null && is<Routine>(data) && data.body !== null) {
            return id;
        }
    }
    throw new Error("No top-level routine in the test input");
}

// Inspect the last routine so preceding declarations are available to calls.
function check(bindings: Bindings, reports: mut<Reports>): string {
    let tasks = resolveHeaders(bindings, reports);
    if (tasks === null || reports.stopped()) {
        throw new Error("Stopped at signatures");
    }
    if (reports.hasErrors()) {
        return reports.latestCode().name;
    }
    preparePrimitives(tasks.editTypes());
    if (!tasks.finishDomains(bindings, reports) || !tasks.finishStorage(bindings, reports)) {
        throw new Error("Header publication failed");
    }
    let headers = tasks.publish(reports);
    const declaration = lastRoutine(bindings);
    const result = headers.bodyResult(declaration);
    if (result === null) {
        throw new Error("No result");
    }
    const arrows = new ArrowBodies();
    let trials = new Trials();
    let context = new Context(bindings, headers, arrows, trials, new Unit(declaration, null, result));
    const body = checkBody(context, reports);
    if (reports.hasErrors()) {
        return reports.latestCode().name;
    }
    if (body === null || is<Unresolved>(body)) {
        throw new Error("Stopped during typing");
    }
    return "ok";
}

class Input {
    readonly bindings: Bindings;
    reports: Reports;

    constructor(bindings: owned<Bindings>, reports: owned<Reports>) {
        this.bindings = move(bindings);
        this.reports = move(reports);
    }
}

function readSource(bytes: owned<InputBytes>): Input {
    let project = new SourceProject(false);
    project.input.limit().source = new SourceLimits(1, 0xffff_ffff, 1000000, 1000);
    project.input.limit().analysis = new AnalysisLimits(128, 100000000, 1000);
    project.input.limit().evaluation = new EvaluationLimits(10000, 128, 100000);
    project.input.module(new ModuleKey("app", "entry.ts", 0), move(bytes), false);
    project.input.root(new ModuleKey("app", "entry.ts", 0));
    const progress = project.finish();
    if (progress === null) {
        throw new Error("Finished project");
    }
    return bindInput(move(progress));
}

function bindInput(progress: owned<Progress>): Input {
    let reports = move(progress.reports);
    progress.reports = null;
    if (reports === null) {
        throw new Error("Admission failed");
    }
    let closure = new Closure();
    const items = progress.collection.admitted.take();
    const syntax = progress.collection.discovery.close(
        progress.collection.admitted.catalog,
        progress.collection.admitted.paths,
        closure,
        move(items),
        reports,
    );
    if (syntax === null) {
        throw new Error("Discovery failed");
    }
    const bindings = bindProject(move(syntax), closure, reports);
    if (!is<Bindings>(bindings)) {
        throw new Error("Binding failed");
    }
    return new Input(move(bindings), move(reports));
}

export function diagnosis(bytes: owned<InputBytes>, start: uint32, end: uint32): string {
    let source = readSource(move(bytes));
    if (source.reports.hasErrors()) {
        return source.reports.latestCode().name;
    }
    const code = check(source.bindings, source.reports);
    if (source.reports.hasErrors() && end !== 0) {
        const span = source.reports.spanAt(source.reports.findingCount() - 1);
        if (span.start() !== start || span.end() !== end) {
            return "wrong site";
        }
    }
    return code;
}

import { Id } from "../../../src/base/identity/id.js";
import { InstanceKey } from "../../../src/core/storage/key.js";
import { spelling, type DeclarationId } from "../../../src/names/declarations/declaration.js";
import { type borrow } from "../../../src/platform/core.js";
import { rowAt, rowCount } from "../../../src/platform/list.js";
import { Promises } from "../../../src/program/loans/promises.js";
import { signature } from "../../../src/program/projection/applications.js";
import { requirements, slotOf } from "../../../src/program/projection/deliveries.js";
import { ProgramRows } from "../../../src/program/rows/program.js";
import { Contents } from "../../../src/program/types/contents.js";
import { declaredSignature } from "../../../src/program/types/declarations.js";
import { Layouts } from "../../../src/program/types/layouts.js";
import type { Headers } from "../../../src/signatures/contracts/completed.js";
import { CallableHeader } from "../../../src/signatures/types/publication.js";
import { Constructor, Routine } from "../../../src/syntax/nodes/declaration.js";
import { noArguments, type TypeId } from "../../../src/types/rows/type-rows.js";
import { Selected } from "../../../src/typing/rows/targets.js";

function ordered(bindings: Bindings, headers: mut<Headers>, type: TypeId, reports: mut<Reports>): string {
    const owner = headers.types().nominalOwner(type);
    const methods = requirements(bindings, owner);
    if (methods.count() !== 2) {
        return "member count";
    }
    const expected = headers.types().argument(type, 0);
    let rows = new ProgramRows();
    for (let i: uint32 = 0; i < 2; i += 1) {
        const member = methods.at(i);
        const name = bindings.nameNode(member);
        if (spelling(bindings.syntax(), name) !== (i === 0 ? "last" : "first") || slotOf(bindings, member) !== i) {
            return "order";
        }
        const key = new InstanceKey(member, type, noArguments, null);
        const applied = signature(bindings, headers, key, bindings.syntax().span(name), reports);
        if (applied === null || applied.receiver === null) {
            return "missing receiver";
        }
        const row = declaredSignature(headers, applied.signature, type, applied.receiver, rows);
        if (!row.receiver || row.inputs.count !== 1 || !row.result.same(expected)) {
            return "contract";
        }
        const receiver = rows.inputs.at(rows.pool.at(row.inputs, 0));
        if (!receiver.type.same(type) || !receiver.content.read()) {
            return "wrong receiver";
        }
    }
    return "ok";
}

function originsOf(bindings: Bindings, headers: mut<Headers>, type: TypeId, reports: mut<Reports>): string {
    const owner = headers.types().nominalOwner(type);
    for (let i = owner.position + 1; i < bindings.count(); i += 1) {
        const id = bindings.declarationAt(i);
        if (!is<Constructor>(bindings.syntax().production(bindings.definition(id)))) {
            continue;
        }
        const key = new InstanceKey(id, type, noArguments, null);
        const site = bindings.syntax().span(bindings.nameNode(id));
        const applied = signature(bindings, headers, key, site, reports);
        if (applied === null) {
            return "constructor";
        }
        let promises = new Promises();
        const target = new Selected(id, type, noArguments, applied, null);
        if (!promises.declare(bindings, headers, target, reports)) {
            return "promises";
        }
        const rows = promises.of(new Id<InstanceKey>(0));
        if (rowCount(rows) !== 2) {
            return "origin count";
        }
        for (let j: uint32 = 0; j < 2; j += 1) {
            const row = rowAt(rows, j);
            if (row.result !== j || row.input !== 1 - j || row.source !== null || !row.certain || !row.access.read()) {
                return "origin";
            }
            if (promises.loans.at(type).field(j, 0) !== j) {
                return "field";
            }
        }
        return "ok";
    }
    return "no constructor";
}

function layoutOf(bindings: Bindings, headers: mut<Headers>, kind: uint32, reports: mut<Reports>): string {
    const last = lastRoutine(bindings);
    const fn = headers.at(last);
    if (!is<CallableHeader>(fn)) {
        return "entry";
    }
    const root = headers.types().parameterType(fn.signature, 0);
    const site = bindings.syntax().span(bindings.nameNode(last));
    let layouts = new Layouts(bindings);
    layouts.include(headers, root);
    if (!layouts.components(headers, site, null, reports)) {
        return "expansion";
    }
    layouts.propagate();
    if (kind === 1) {
        return ordered(bindings, headers, root, reports);
    }
    if (kind === 2) {
        return originsOf(bindings, headers, root, reports);
    }
    const contents = new Contents(headers, layouts, root, null);
    let seen: uint32 = 0;
    for (let i: uint32 = 0; i < contents.count(); i += 1) {
        if (contents.at(i).same(root)) {
            seen += 1;
        }
    }
    if (seen !== 1 || layouts.count() !== 2) {
        return "layout closure";
    }
    let rows = new ProgramRows();
    for (let i: uint32 = 0; i < layouts.count(); i += 1) {
        layouts.publish(headers, layouts.at(i), null, true, rows);
    }
    const layout = rows.classLayout(root);
    if (layout === null || layout.fields.count !== 2) {
        return "members";
    }
    const first = rows.fields.at(rows.pool.at(layout.fields, 0));
    const second = rows.fields.at(rows.pool.at(layout.fields, 1));
    if (first.name !== "next" || first.frozen || second.name !== "number" || !second.frozen) {
        return "field order";
    }
    if (!rows.hasEvidence(root) || rows.layoutCopies(root) || rows.implicit(root)) {
        return "copy evidence";
    }
    return "ok";
}

export function inspectLayout(bytes: owned<InputBytes>, kind: uint32): string {
    let source = readSource(move(bytes));
    const bindings: borrow<Bindings> = source.bindings;
    let tasks = resolveHeaders(bindings, source.reports);
    if (tasks === null || source.reports.stopped()) {
        return "resolution";
    }
    if (source.reports.hasErrors()) {
        return source.reports.latestCode().name;
    }
    preparePrimitives(tasks.editTypes());
    if (!tasks.finishDomains(bindings, source.reports) || !tasks.finishStorage(bindings, source.reports)) {
        return "storage";
    }
    let headers = tasks.publish(source.reports);
    if (source.reports.hasErrors()) {
        return source.reports.latestCode().name;
    }
    return layoutOf(bindings, headers, kind, source.reports);
}

import type { Program } from "../../../src/program/rows/program.js";
import type { DeliveryKey } from "../../../src/core/storage/key.js";
import { Cleanup, FieldPart, Storage } from "../../../src/core/storage/layout.js";

import { matchesImplementation } from "../../../src/program/assembly/validation.js";

// A free function cannot replace a method of the same name and input type.
export function explicitReceiver(program: Program): string {
    if (program.rows.deliveries.count() !== 1) {
        return "delivery";
    }
    const delivery = program.delivery(new Id<DeliveryKey>(0));
    const layout = program.interfaceLayout(delivery.seen);
    if (layout === null || delivery.functions.count !== 1) {
        return "length";
    }
    const count = program.rows.pool.at(delivery.functions, 0);
    if (!matchesImplementation(program, layout, delivery.concrete, 0, count)) {
        return "method";
    }
    for (let i: uint32 = 0; i < program.entries(); i += 1) {
        const entry = program.entry(i);
        if (entry.name !== "size") {
            continue;
        }
        return matchesImplementation(program, layout, delivery.concrete, 0, entry.instance) ? "free function" : "ok";
    }
    return "missing free function";
}

export function publishedDelivery(program: Program): string {
    if (program.deliveries() !== 1) {
        return "delivery count";
    }
    const delivery = program.delivery(new Id<DeliveryKey>(0));
    const face = program.interfaceLayout(delivery.seen);
    const owner = program.classLayout(delivery.concrete);
    if (face === null || face.name !== "Cell" || owner === null || owner.name !== "Box") {
        return "types";
    }
    if (delivery.functions.count !== 2 || face.requirements.count !== 2) {
        return "slot count";
    }
    const actual = program.types.argument(delivery.concrete, 0);
    const result = program.types.argument(delivery.seen, 0);
    if (!program.types.argument(result, 0).same(actual)) {
        return "application";
    }
    for (let slot: uint32 = 0; slot < 2; slot += 1) {
        const method = program.instance(program.at(delivery.functions, slot));
        if (method.name !== (slot === 0 ? "last" : "first")) {
            return "order";
        }
        const receiver = method.application.owner;
        if (receiver === null || !receiver.same(delivery.concrete)) {
            return "instance";
        }
        const required = program.requirement(program.at(face.requirements, slot)).signature;
        if (!required.result.same(result) || !method.signature.result.same(result)) {
            return "result";
        }
        if (!required.receiver || !method.signature.receiver) {
            return "no receiver";
        }
        const concrete = program.input(program.at(method.signature.inputs, 0));
        const seen = program.input(program.at(required.inputs, 0));
        if (!seen.type.same(delivery.seen) || !concrete.type.same(receiver)) {
            return "receiver";
        }
    }
    return "ok";
}

export function signatureOnly(program: Program): string {
    const main = program.instance(new Id<InstanceKey>(0));
    const tag = program.input(program.at(main.signature.inputs, 0)).type;
    const argument = program.types.argument(tag, 0);
    const layout = program.classLayout(argument);
    if (layout === null || layout.name !== "Token" || program.copies(argument)) {
        return "type argument";
    }
    if (!is<Storage>(program.cleanup(argument)) || !is<Storage>(program.cleanup(tag))) {
        return "storage";
    }
    const cell = program.input(program.at(main.signature.inputs, 1)).type;
    const face = program.interfaceLayout(cell);
    if (face === null || face.requirements.count !== 1 || program.deliveries() !== 0) {
        return "unused requirement";
    }
    const signature = program.requirement(program.at(face.requirements, 0)).signature;
    if (!signature.result.same(argument) || !signature.receiver) {
        return "closed requirement";
    }
    if (!program.input(program.at(signature.inputs, 0)).type.same(cell)) {
        return "applied";
    }
    if (!is<Cleanup>(program.cleanup(cell))) {
        return "interface end";
    }
    return "ok";
}

export function nestedEnds(program: Program): string {
    const main = program.instance(new Id<InstanceKey>(0));
    const type = program.input(program.at(main.signature.inputs, 0)).type;
    const plan = program.cleanup(type);
    if (!is<Cleanup>(plan) || plan.parts.count !== 2 || plan.hook !== null) {
        return "cleanup";
    }
    for (let i: uint32 = 0; i < 2; i += 1) {
        const item = program.part(program.at(plan.parts, i));
        if (!is<FieldPart>(item) || item.position !== 2 - 2 * i) {
            return "field order";
        }
        const part = program.cleanup(item.type);
        if (!is<Cleanup>(part) || part.hook === null) {
            return "hook";
        }
        const owner = program.instance(part.hook).application.owner;
        if (owner === null || !owner.same(item.type)) {
            return "applied hook";
        }
    }
    return "ok";
}

import { ById, type Choice, SelectionIssue } from "../../../src/program/targets/selection/facts.js";
import type { Entry } from "../../../src/program/rows/boundary.js";
import { appendRow, createList } from "../../../src/platform/list.js";
import { laidOut } from "../../../src/core/storage/layout.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";

export function demandEvidence(program: Program): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        return "selection";
    }
    for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
        const demand = rowAt(selected.demand, i);
        const type = demand.subject;
        if (!is<Id<TypeRow>>(type) || !laidOut(program.types.kind(type))) {
            continue;
        }
        if (!program.rows.hasEvidence(type)) {
            return demand.reason;
        }
        program.copies(type);
        program.cleanup(type);
    }
    return "ok";
}
