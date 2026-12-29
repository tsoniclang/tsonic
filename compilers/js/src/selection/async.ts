import { Id } from "@base/identity/id";
import { Graph } from "@base/order/graph";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Fillers, wholeSlot } from "@core/bodies/fillers";
import { Call, externalOfTarget } from "@core/operations/call";
import { Move, Write } from "@core/operations/transfer";
import { Edge } from "@core/bodies/edge";
import {
    Always,
    ByFlag,
    Caller,
    EndRemaining,
    Lose,
    Possible,
    Replace,
    ResumeWaiting,
    RunEnd,
    Shorten,
    Start,
    type WaitingId,
    Whole,
} from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { ClosingBody, Raising, Returning, Value } from "@core/bodies/ways";
import { Await, Leave, ReturnExit, Yield } from "@core/operations/control";
import { Cleanup, type Field } from "@core/storage/layout";
import type { Slot, SlotId } from "@core/storage/slot";
import { type borrow, is, move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, type SourceSite } from "@program/targets/refusal";
import type { Selection } from "@program/targets/selection/selection";
import { FieldPart } from "@program/types/type-contents";
import { kindCallable, kindTask } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import { codeTask, codeThen, inBody } from "./diagnostic.js";
import type { JavaScriptRequest } from "./request.js";

// A class method is a separate function. Only a property on the result participates in promise resolution.
function thenable(program: Program, type: TypeId): boolean {
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = program.types.member(type, i);
        if (program.types.kind(arm).same(kindTask)) {
            return true;
        }
        const fields = program.fieldsOf(arm);
        if (fields === null) {
            continue;
        }
        for (let j: uint32 = 0; j < fields.count; j += 1) {
            const field = program.field(program.at(fields, j));
            if (field.name !== "then") {
                continue;
            }
            for (let k: uint32 = 0; k < program.types.memberCount(field.type); k += 1) {
                if (program.types.kind(program.types.member(field.type, k)).same(kindCallable)) {
                    return true;
                }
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
        if (!selection.index.release(type)) {
            continue;
        }
        const cleanup = program.cleanup(type);
        if (!is<Cleanup>(cleanup) || cleanup.hook !== null) {
            continue;
        }
        for (let cursor = selection.contents.first(type); cursor !== 0; cursor = selection.contents.next(cursor)) {
            const part = selection.contents.edge(cursor);
            const path = part.path;
            if (!part.owned || !is<FieldPart>(path)) {
                continue;
            }
            if (!program.types.kind(part.type).same(kindTask)) {
                parents.connect(part.type.position, owner);
                continue;
            }
            const members = program.fieldsOf(type);
            if (members !== null) {
                fields.replace(owner, program.at(members, path.position).position + 1);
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
            if (fields.at(outer) !== 0) {
                continue;
            }
            fields.replace(outer, field);
            pending.append(outer);
        }
    }
    return move(fields);
}

// Only a unique supplier identifies a creation site. Stop at an input,
// a choice or a store that might have been overwritten.
function creation(program: Program, code: Verified, slot: SlotId): SourceSite | null {
    const makers = new Fillers(code.body);
    let current = slot;
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        const id = makers.source(current);
        if (id === null) {
            return null;
        }
        const row = code.body.row(id);
        const op = row.operation;
        if (is<Call>(op)) {
            return siteOf(program, row.origin);
        }
        if (is<Write>(op) && is<Id<Slot>>(op.value)) {
            current = op.value;
        } else if (is<Move>(op)) {
            const source = wholeSlot(code.body, op.place);
            if (source === null) {
                return null;
            }
            current = source;
        } else {
            return null;
        }
    }
    return null;
}

// A returning Leave keeps its own result occupied until delivery or displacement.
// Another return in the same finalizer can have a different guarded slot.
function pending(code: Verified, first: WaitingId | null, slot: SlotId): boolean {
    for (let id = first; id !== null; id = code.waiting(id).parent) {
        const reason = code.waiting(id).reason;
        if (!is<Returning>(reason)) {
            continue;
        }
        const result = reason.result;
        if (is<Value>(result) && result.mode.owned() && result.slot.same(slot)) {
            return true;
        }
    }
    return false;
}

function ordinaryLoss(program: Program, code: Verified, fields: Uint32Vector): Refusal | null {
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const start = code.start(id);
        const answer = code.answer(id);
        if (start.closing !== null || !is<Possible>(answer)) {
            continue;
        }
        const site = start.site;
        const op = is<Edge>(site)
            ? site.operation
            : is<Replace>(site)
              ? site.write
              : is<Shorten>(site)
                ? site.call
                : null;
        if (op === null) {
            continue;
        }
        const route = code.route(answer.route);
        if (is<Raising | ClosingBody>(route.reason)) {
            continue;
        }
        for (let action = route.first; action !== null; action = code.action(action).then) {
            const work = code.action(action).work;
            let type: TypeId | null = null;
            let slot: SlotId | null = null;
            if (is<RunEnd>(work)) {
                const release = code.release(work.step);
                slot = wholeSlot(code.body, release.place);
                if (
                    is<Always>(release.when) ||
                    (is<ByFlag>(release.when) && slot !== null && pending(code, start.waiting, slot))
                ) {
                    type = release.type;
                }
            } else if (is<EndRemaining>(work)) {
                const parts = code.remaining(work.parts);
                if (is<Whole>(parts.live)) {
                    slot = parts.source;
                    type = code.body.slot(parts.source).type;
                }
            } else if (is<Lose>(work) && is<Value>(work.result) && work.result.mode.owned()) {
                type = work.result.type;
                slot = work.result.slot;
            }
            if (type === null) {
                continue;
            }
            const field = fields.at(type.position);
            if (field === 0 && !program.types.kind(type).same(kindTask)) {
                continue;
            }
            const where = siteOf(program, code.body.row(op).origin);
            let related: SourceSite | null = null;
            let message = "Await this task, hand it on, or call it as a statement to run it in the background.";
            if (field !== 0) {
                const item = program.field(new Id<Field>(field - 1));
                message = concat(
                    concat("To keep an optional task, make field '", item.name),
                    "' nullable, move the task out and restore null before awaiting it.",
                );
                const origin = item.origin;
                if (origin !== null) {
                    related = siteOf(program, origin);
                }
            } else if (slot !== null) {
                related = creation(program, code, slot);
            }
            let refusal = new Refusal(codeTask, message, where);
            if (related !== null && related.instance === where.instance && related.source === where.source) {
                refusal.related = related;
            }
            return move(refusal);
        }
    }
    return null;
}

// A saved return can be displaced on every path. Only a real start
// reaching Caller, possibly through ResumeWaiting, delivers the value.
function delivered(code: Verified): Uint32Vector {
    let results = zeros(code.body.slotCount());
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const answer = code.answer(new Id<Start>(i));
        if (!is<Possible>(answer)) {
            continue;
        }
        let route = answer.route;
        for (;;) {
            const to = code.route(route).to;
            if (is<ResumeWaiting>(to)) {
                route = code.waiting(to.waiting).resume;
                continue;
            }
            if (is<Caller>(to) && is<Value>(to.result)) {
                results.replace(to.result.slot.position, 1);
            }
            break;
        }
    }
    return move(results);
}

function bodyOf(program: Program, layout: Layout, body: uint32, fields: Uint32Vector): Refusal | null {
    const code: borrow<Verified> = layout.bodies.code(program, body);
    const form = layout.bodies.form(program, body);
    const result = code.body.result;
    const returns =
        form.waits && !form.yields && result !== null && thenable(program, result.type) ? delivered(code) : null;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const row = code.body.row(id);
        const operation = row.operation;
        let type: TypeId | null = null;
        if (returns !== null && is<Leave>(operation) && is<ReturnExit>(operation.exit)) {
            const slot = operation.exit.value;
            if (slot !== null && returns.at(slot.position) !== 0) {
                type = code.body.slot(slot).type;
            }
        }
        if (
            is<Call>(operation) &&
            operation.result !== null &&
            externalOfTarget(layout.selection.index.target(body, id, operation)) !== null &&
            code.completes(id)
        ) {
            const given = code.body.slot(operation.result).type;
            if (program.types.kind(given).same(kindTask)) {
                type = program.types.argument(given, 0);
            }
        }
        if (is<Await>(operation) && operation.result !== null && code.completes(id)) {
            type = code.body.slot(operation.result).type;
        }
        if (form.waits && is<Yield>(operation)) {
            const value = operation.value;
            if (is<Id<Slot>>(value)) {
                type = code.body.slot(value).type;
            }
        }
        if (type !== null && thenable(program, type)) {
            return new Refusal(
                codeThen,
                "Promise resolution would unwrap this value. Put it in a record before returning or yielding it.",
                siteOf(program, row.origin),
            );
        }
    }
    return ordinaryLoss(program, code, fields);
}

export function checkAsync(program: Program, layout: Layout, request: JavaScriptRequest): Refusal | null {
    const fields = taskFields(program, request.selection);
    for (let i: uint32 = 0; i < request.bodies.count(); i += 1) {
        const result = bodyOf(program, layout, request.bodies.at(i), fields);
        if (result !== null) {
            return inBody(program, request.bodies.at(i), result);
        }
    }
    return null;
}
