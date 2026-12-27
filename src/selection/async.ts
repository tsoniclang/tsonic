import type { BodyRows } from "@core/bodies/body";
import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { wayClosed } from "@core/bodies/edge";
import { Fillers } from "@core/bodies/fillers";
import { Release, type ReleaseList, type ReleaseListId, type ReleaseStep, type ScopeExit } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import { Advance, Await, Start, Yield } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { type Cleanup, type Field, FieldPart } from "@core/storage/layout";
import type { Slot } from "@core/storage/slot";
import { type borrow, is, move, type origins, type uint32 } from "@platform/core";
import type { Program, ProgramRows } from "@program/rows/program";
import { failure } from "@program/targets/exits";
import { frameBody, makerOf } from "@program/targets/frames";
import type { Reach } from "@program/targets/reach";
import { Refusal, siteOf } from "@program/targets/refusal";
import { kindAsyncSequence, kindCallable, kindTask } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import { codeTask, codeThen, codeUnstarted } from "./diagnostic.js";

// A class method is a separate function. Only a property on the result participates in promise resolution.
function thenable(program: Program, layout: Layout, type: TypeId): boolean {
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = program.types.member(type, i);
        if (program.types.kind(arm).same(kindTask)) return true;
        const table = program.rows.interfaceLayout(arm);
        if (table !== null) for (let n: uint32 = 0; n < table.requirements.count; n += 1) {
            if ((layout.views.name(arm, n) ?? "") === "then") return true;
        }
        const fields = program.rows.fieldsOf(arm);
        if (fields === null) continue;
        for (let j: uint32 = 0; j < fields.count; j += 1) {
            const field = program.rows.fields.at(program.rows.pool.at(fields, j));
            if (field.name !== "then") continue;
            for (let k: uint32 = 0; k < program.types.memberCount(field.type); k += 1) {
                if (program.types.kind(program.types.member(field.type, k)).same(kindCallable)) return true;
            }
        }
    }
    return false;
}

function needsStart(program: Program, layout: Layout, call: Call): boolean {
    const body = frameBody(program, layout.bodies, call);
    if (body === null) return false;
    const code: borrow<Verified> = layout.bodies.code(program, body);
    for (let i: uint32 = 0; i < code.facts.exits.count(); i += 1) {
        const exit = code.facts.exits.at(new Id<ScopeExit>(i));
        if (!exit.edge.way.same(wayClosed) || !is<Start>(code.body.rows.operations.at(exit.edge.operation).operation)) continue;
        let next = exit.releases;
        while (next !== null) {
            const row = code.facts.lists.at(next);
            const step = code.facts.releases.at(row.step);
            if (is<Release>(step) && layout.releasing.has(step.type)) return true;
            next = row.rest;
        }
    }
    return false;
}

// One plus the field that necessarily releases a task. Only owned fields of a whole
// value without a hook propagate this fact. Arms, elements and hidden payloads do not.
function taskFields(program: Program): Uint32Vector {
    const rows: borrow<ProgramRows> = program.rows;
    const count = program.types.count();
    let fields = zeros(count);
    let parents = new Graph(count);
    let pending = new Uint32Vector(count);
    for (let i: uint32 = 0; i < rows.cleanups.count(); i += 1) {
        const cleanup = rows.cleanups.at(new Id<Cleanup>(i));
        if (cleanup.hook !== null) continue;
        const owner = cleanup.type.position;
        for (let j: uint32 = 0; j < cleanup.parts.count; j += 1) {
            const part = rows.parts.at(rows.pool.at(cleanup.parts, j));
            if (!is<FieldPart>(part)) continue;
            if (!program.types.kind(part.type).same(kindTask)) {
                parents.connect(part.type.position, owner);
                continue;
            }
            const members = rows.fieldsOf(cleanup.type);
            if (members !== null) {
                fields.replace(owner, rows.pool.at(members, part.position).position + 1);
                pending.append(owner);
            }
            break;
        }
    }
    while (pending.count() !== 0) {
        const inner = pending.pop();
        const field = fields.at(inner);
        for (let edge = parents.first(inner); edge !== 0; edge = parents.next(edge)) {
            const outer = parents.target(edge);
            if (fields.at(outer) !== 0) continue;
            fields.replace(outer, field);
            pending.append(outer);
        }
    }
    return move(fields);
}

// Shared tails and either arms are numbered before their parents. Inspect each list once.
class Owners {
    private readonly program: borrow<Program, program>;
    private readonly code: borrow<Verified, code>;
    private readonly fillers: origins<Fillers, code>;
    private lists: Uint32Vector;
    private readonly fields: borrow<Uint32Vector, fields>;

    constructor(program: Program, layout: Layout, code: Verified, fields: Uint32Vector) {
        this.fields = fields;
        this.program = program;
        this.code = code;
        this.fillers = new Fillers(code.body.rows);
        let advanced = zeros(code.body.rows.slots.count());
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.rows.operations.at(id).operation;
            if (is<Advance>(op)) advanced.replace(op.sequence.position, 1);
        }
        this.lists = new Uint32Vector(code.facts.lists.count());
        for (let j: uint32 = 0; j < code.facts.lists.count(); j += 1) {
            const row = code.facts.lists.at(new Id<ReleaseList>(j));
            const step = code.facts.releases.at(row.step);
            let found: uint32 = 0;
            if (!is<Release>(step)) {
                found = this.first(step.first);
                if (found === 0) found = this.first(step.second);
            } else if (!step.plain && this.unused(layout, advanced, step)) found = row.step.position + 1;
            if (found === 0) found = this.first(row.rest);
            this.lists.append(found);
        }
    }

    private first(list: ReleaseListId | null): uint32 { return list === null ? 0 : this.lists.at(list.position); }

    private unused(layout: Layout, advanced: Uint32Vector, step: Release): boolean {
        const kind = this.program.types.kind(step.type);
        if (kind.same(kindTask) || this.fields.at(step.type.position) !== 0) return true;
        if (!kind.same(kindAsyncSequence)) return false;
        const rows: borrow<BodyRows> = this.code.body.rows;
        const slot = rows.places.at(step.place).root;
        if (!is<Id<Slot>>(slot) || advanced.at(slot.position) !== 0) return false;
        const by = makerOf(rows, this.fillers, slot);
        if (by === null) return false;
        const call = rows.operations.at(by).operation;
        return is<Call>(call) && needsStart(this.program, layout, call);
    }

    check(id: OperationId, list: ReleaseListId | null): Refusal | null {
        const found = this.first(list);
        if (found === 0) return null;
        const release = this.code.facts.releases.at(new Id<ReleaseStep>(found - 1));
        if (!is<Release>(release)) return null;
        const rows: borrow<BodyRows> = this.code.body.rows;
        const site = siteOf(this.program, rows.operations.at(id).origin);
        const root = rows.places.at(release.place).root;
        const field = this.fields.at(release.type.position);
        if (field !== 0) {
            const member = this.program.rows.fields.at(new Id<Field>(field - 1));
            const text = concat(concat("Await the task before storing its result, or make field '", member.name), "' nullable, move the task out and restore null before awaiting it.");
            const owner = is<Id<Slot>>(root) ? rows.slots.at(root).name : null;
            let problem = new Refusal(codeTask, text, owner === null ? site : siteOf(this.program, owner.origin));
            const origin = member.origin;
            if (origin !== null) problem.related = siteOf(this.program, origin);
            return problem;
        }
        const task = this.program.types.kind(release.type).same(kindTask);
        const message = task ? "Await this task, hand it on, or call it as a statement to run it in the background."
            : "Consume this async sequence or pass it on before its inputs need cleanup.";
        let answer = new Refusal(task ? codeTask : codeUnstarted, message, site);
        if (is<Id<Slot>>(root)) {
            const by = makerOf(rows, this.fillers, root);
            const name = rows.slots.at(root).name;
            if (by !== null) answer.related = siteOf(this.program, rows.operations.at(by).origin);
            else if (name !== null) answer.related = siteOf(this.program, name.origin);
        }
        return answer;
    }
}

function bodyOf(program: Program, layout: Layout, body: uint32, fields: Uint32Vector): Refusal | null {
    const code: borrow<Verified> = layout.bodies.code(program, body);
    const form = layout.bodies.form(program, body);
    const result = code.body.result;
    const bad = form.waits && !form.yields && result !== null && thenable(program, layout, result.type);
    const owners = new Owners(program, layout, code, fields);
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const row = code.body.rows.operations.at(id);
        const operation = row.operation;
        let type: TypeId | null = null;
        if (is<Await>(operation) && operation.result !== null) type = code.body.rows.slots.at(operation.result).type;
        if (form.waits && is<Yield>(operation)) {
            const value = operation.value;
            if (is<Id<Slot>>(value)) type = code.body.rows.slots.at(value).type;
        }
        if (bad || (type !== null && thenable(program, layout, type))) {
            return new Refusal(codeThen, "Promise resolution would unwrap this value. Put it in a record before returning or yielding it.", siteOf(program, row.origin));
        }
        const previous = owners.check(id, code.facts.operations.at(id).previous);
        if (previous !== null) return previous;
    }
    for (let j: uint32 = 0; j < code.facts.exits.count(); j += 1) {
        const exit = code.facts.exits.at(new Id<ScopeExit>(j));
        if (exit.edge.way.same(wayClosed) || failure(code, exit.edge)) continue;
        const refusal = owners.check(exit.edge.operation, exit.releases);
        if (refusal !== null) return refusal;
    }
    return null;
}

export function checkAsync(program: Program, layout: Layout, reach: Reach): Refusal | null {
    const fields = taskFields(program);
    for (let i: uint32 = 0; i < reach.bodies.count(); i += 1) {
        const result = bodyOf(program, layout, reach.bodies.at(i), fields);
        if (result !== null) return result;
    }
    return null;
}
