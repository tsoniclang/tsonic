import { captureIndex, inputFor, frameField, needsFrame } from "../../selection/frames.js";
import { scalar } from "../../layout/union.js";
import type { Storage, Binding, SelectedBody } from "@program/targets/control/bodies";
import { createList, appendRow, rowAt, rowCount, type List } from "@platform/list";
import { move, type borrow, type mut, type uint32 } from "@platform/core";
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
        const guarded =
            !capturedLoan &&
            (field !== null || rights.conditional) &&
            (release ||
                (!row.mode.owned() && !register) ||
                rights.sharedCell ||
                !scalar(link.program.types.kind(row.type)));
        const form = storageType(link, row, guarded);
        appendRow(result, new Home(form, field, release, guarded));
    }
    return move(result);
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
