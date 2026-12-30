import {
    type Cleanup,
    EndValue,
    type GeneralRef,
    Guarded,
    Ordered,
    type Region,
    type Step,
    type StepRef,
    type Work,
} from "@program/targets/control/cleanup";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { captureIndex, inputFor, frameField, needsFrame } from "../../selection/frames.js";
import { scalar } from "../../layout/union.js";
import type { Storage, Binding, SelectedBody } from "@program/targets/control/bodies";
import { createList, appendRow, replaceRow, rowAt, rowCount, type List } from "@platform/list";
import { is, move, type borrow, type mut, type uint32 } from "@platform/core";
import { runtimeBox, runtimeKeep } from "../../runtime/catalog.js";
import { contentType } from "../types/typing.js";
import type { Id } from "@base/identity/id";
import { BindingRef } from "@core/bodies/structure";
import type { Type } from "../../tree/type.js";
import type { Link } from "./link.js";

export class Home {
    readonly type: Id<Type> | null;
    readonly field: uint32 | null;
    readonly explicitEnd: boolean;
    readonly guarded: boolean;
    constructor(type: Id<Type> | null, field: uint32 | null, explicitEnd: boolean, guarded: boolean) {
        this.type = type;
        this.field = field;
        this.explicitEnd = explicitEnd;
        this.guarded = guarded;
    }
}

export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    return body.binding(id);
}

export function homes(link: mut<Link>, body: SelectedBody): List<Home> {
    let result = createList<Home>();
    const suspended = needsFrame(body);
    for (let position: uint32 = 0; position < rowCount(body.bindings); position += 1) {
        const id = new BindingRef(body.owner, position);
        const row = binding(body, id);
        const rights: borrow<Storage> = row.storage;
        const field: uint32 | null = suspended && frameField(body, position) ? position : null;
        const register =
            field !== null &&
            !rights.sharedCell &&
            !row.mode.mutable() &&
            scalar(link.program.types.kind(row.type)) &&
            inputFor(body.signature, position) !== null;
        const release = row.mode.owned() && link.layout.releasing.has(row.type);
        const capturedLoan = field !== null && !row.mode.owned() && captureIndex(body.signature, position) !== null;
        // An absent arm has nothing to end, and Mojo asks for the end of every value that it follows.
        const absentArm = release && captureIndex(body.signature, position) === null && union(link, row.type);
        const guarded =
            !capturedLoan &&
            (field !== null || rights.conditional || absentArm) &&
            (release ||
                (!row.mode.owned() && !register) ||
                rights.sharedCell ||
                !scalar(link.program.types.kind(row.type)));
        const form = storageType(link, row, guarded);
        appendRow(result, new Home(form, field, release, guarded));
    }
    return move(result);
}

function union(link: Link, type: TypeId): boolean {
    return link.layout.releasing.requiresPlan(type) && link.program.types.kind(type).same(kindUnion);
}

// The values that a flag decides about. Mojo has no flag of its own for them.
function flagged(cleanup: Cleanup, count: uint32): Uint32Vector {
    let marks = zeros(count);
    for (let i: uint32 = 0; i < rowCount(cleanup.regions); i += 1) {
        const region: borrow<Region | null> = rowAt(cleanup.regions, i);
        if (region === null) {
            continue;
        }
        const form: borrow<Ordered | GeneralRef> = region.form;
        if (!is<Ordered>(form)) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(form.ends); j += 1) {
            const end = rowAt(form.ends, j);
            if (end.condition !== null) {
                markEnd(end.work, marks);
            }
        }
    }
    for (let i: uint32 = 0; i < rowCount(cleanup.generals); i += 1) {
        const steps: borrow<List<Step>> = rowAt(cleanup.generals, i).steps;
        for (let j: uint32 = 0; j < rowCount(steps); j += 1) {
            const step = rowAt(steps, j);
            if (is<Guarded>(step)) {
                markArm(steps, step.yes, step.join, marks);
                markArm(steps, step.no, step.join, marks);
            }
        }
    }
    return move(marks);
}

function markArm(steps: List<Step>, first: StepRef | null, join: StepRef | null, marks: mut<Uint32Vector>): void {
    let current = first;
    while (current !== null && (join === null || current.position !== join.position)) {
        const step = rowAt(steps, current.position);
        if (is<Guarded>(step)) {
            current = step.join;
        } else {
            markEnd(step.work, marks);
            current = step.success;
        }
    }
}

function markEnd(work: Work, marks: mut<Uint32Vector>): void {
    if (is<EndValue>(work) && is<BindingRef>(work.value.root) && rowCount(work.value.path) === 0) {
        marks.replace(work.value.root.position, 1);
    }
}

export function guardFlagged(link: mut<Link>, body: SelectedBody, cleanup: Cleanup, storage: mut<List<Home>>): void {
    const marks = flagged(cleanup, rowCount(body.bindings));
    for (let position: uint32 = 0; position < marks.count(); position += 1) {
        const field = rowAt(storage, position).field;
        const open = rowAt(storage, position).explicitEnd && !rowAt(storage, position).guarded;
        const id = new BindingRef(body.owner, position);
        const row = binding(body, id);
        if (marks.at(position) === 0 || !open || captureIndex(body.signature, position) !== null) {
            continue;
        }
        const form = storageType(link, row, true);
        const guarded = new Home(form, field, true, true);
        replaceRow(storage, position, move(guarded));
    }
}

export function retained(body: SelectedBody, storage: List<Home>): List<BindingRef> {
    let ids = createList<BindingRef>();
    for (let i: uint32 = 0; i < rowCount(storage); i += 1) {
        if (rowAt(storage, i).explicitEnd) {
            appendRow(ids, new BindingRef(body.owner, i));
        }
    }
    return move(ids);
}

export function storageType(link: mut<Link>, row: Binding, guarded: boolean): Id<Type> {
    let form = contentType(link, row.type, row.mode);
    if (row.storage.sharedCell) {
        const box = link.runtime(runtimeBox);
        form = link.typeOf1(box, form);
    }
    if (guarded) {
        const keep = link.runtime(runtimeKeep);
        form = link.typeOf1(keep, form);
    }
    return form;
}
