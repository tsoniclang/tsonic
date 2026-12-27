import { Id } from "@base/identity/id";
import { Graph } from "@base/order/graph";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Edge } from "@core/bodies/edge";
import { Always, EndRemaining, Lose, RunEnd, Whole } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { ClosingBody, Possible, Raising, Replace, Shorten, Start, Value } from "@core/bodies/ways";
import { Await, Yield } from "@core/operations/control";
import { Cleanup, type Field } from "@core/storage/layout";
import type { Slot } from "@core/storage/slot";
import { type borrow, is, move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { Selection } from "@program/targets/selection/selection";
import { kindCallable, kindTask } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { codeTask, codeThen } from "./diagnostic.js";
import type { JavaScriptRequest } from "./request.js";

// A class method is a separate function. Only a property on the result participates in promise resolution.
function thenable(program: Program, layout: Layout, type: TypeId): boolean {
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = program.types.member(type, i);
        if (program.types.kind(arm).same(kindTask)) return true;
        const table = program.interfaceLayout(arm);
        if (table !== null) for (let n: uint32 = 0; n < table.requirements.count; n += 1) {
            if ((layout.views.name(arm, n) ?? "") === "then") return true;
        }
        const fields = program.fieldsOf(arm);
        if (fields === null) continue;
        for (let j: uint32 = 0; j < fields.count; j += 1) {
            const field = program.field(program.at(fields, j));
            if (field.name !== "then") continue;
            for (let k: uint32 = 0; k < program.types.memberCount(field.type); k += 1) {
                if (program.types.kind(program.types.member(field.type, k)).same(kindCallable)) return true;
            }
        }
    }
    return false;
}

// A mandatory owned field makes its ordinary loss certain. An optional
// payload, a collection or a user end hook can consume it another way.
function taskFields(program: Program, selection: Selection): Uint32Vector {
    const count = program.types.count();
    let fields = zeros(count);
    let parents = new Graph(count);
    let pending = new Uint32Vector(count);
    for (let owner: uint32 = 0; owner < count; owner += 1) {
        const type = new Id<TypeRow>(owner);
        if (!selection.index.release(type)) continue;
        const cleanup = program.cleanup(type);
        if (!is<Cleanup>(cleanup) || cleanup.hook !== null) continue;
        for (let cursor = selection.contents.first(type); cursor !== 0; cursor = selection.contents.next(cursor)) {
            const part = selection.contents.edge(cursor);
            if (!part.owned || part.path.kind !== "Field") continue;
            if (!program.types.kind(part.type).same(kindTask)) {
                parents.connect(part.type.position, owner);
                continue;
            }
            const members = program.fieldsOf(type);
            if (members !== null) {
                fields.replace(owner, program.at(members, part.path.position).position + 1);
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

function ordinaryLoss(program: Program, code: Verified, fields: Uint32Vector): Refusal | null {
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const start = code.start(id);
        const answer = code.answer(id);
        if (start.closing !== null || !is<Possible>(answer)) continue;
        const site = start.site;
        const op = is<Edge>(site) ? site.operation : is<Replace>(site) ? site.write : is<Shorten>(site) ? site.call : null;
        if (op === null) continue;
        const route = code.route(answer.route);
        if (is<Raising | ClosingBody>(route.reason)) continue;
        for (let action = route.first; action !== null; action = code.action(action).then) {
            const work = code.action(action).work;
            let type: TypeId | null = null;
            if (is<RunEnd>(work)) {
                const release = code.release(work.step);
                if (is<Always>(release.when)) type = release.type;
            } else if (is<EndRemaining>(work)) {
                const parts = code.remaining(work.parts);
                if (is<Whole>(parts.live)) type = code.body.slot(parts.source).type;
            } else if (is<Lose>(work) && is<Value>(work.result) && work.result.mode.owned()) type = work.result.type;
            if (type === null) continue;
            const field = fields.at(type.position);
            if (field === 0 && !program.types.kind(type).same(kindTask)) continue;
            const where = siteOf(program, code.body.row(op).origin);
            let refusal = new Refusal(codeTask, "Await this task, hand it on, or call it as a statement to run it in the background.", where);
            if (field !== 0) {
                const origin = program.field(new Id<Field>(field - 1)).origin;
                if (origin !== null) refusal.related = siteOf(program, origin);
            }
            return move(refusal);
        }
    }
    return null;
}

function bodyOf(program: Program, layout: Layout, body: uint32, fields: Uint32Vector): Refusal | null {
    const code: borrow<Verified> = layout.bodies.code(program, body);
    const form = layout.bodies.form(program, body);
    const result = code.body.result;
    const bad = form.waits && !form.yields && result !== null && thenable(program, layout, result.type);
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const row = code.body.row(id);
        const operation = row.operation;
        let type: TypeId | null = null;
        if (is<Await>(operation) && operation.result !== null) type = code.body.slot(operation.result).type;
        if (form.waits && is<Yield>(operation)) {
            const value = operation.value;
            if (is<Id<Slot>>(value)) type = code.body.slot(value).type;
        }
        if (bad || (type !== null && thenable(program, layout, type))) {
            return new Refusal(codeThen, "Promise resolution would unwrap this value. Put it in a record before returning or yielding it.", siteOf(program, row.origin));
        }
    }
    return ordinaryLoss(program, code, fields);
}

export function checkAsync(program: Program, layout: Layout, request: JavaScriptRequest): Refusal | null {
    const fields = taskFields(program, request.selection);
    for (let i: uint32 = 0; i < request.bodies.count(); i += 1) {
        const result = bodyOf(program, layout, request.bodies.at(i), fields);
        if (result !== null) return result;
    }
    return null;
}
