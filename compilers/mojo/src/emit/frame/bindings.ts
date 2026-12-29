import type { Storage, Binding, SelectedBody } from "@program/targets/control/bodies";
import { createList, appendRow, rowAt, rowCount, type List } from "@platform/list";
import { move, type borrow, type mut, type uint32 } from "@platform/core";
import { runtimeBox, runtimeKeep } from "../../runtime/catalog.js";
import { needsFrame } from "../../selection/frames.js";
import { contentType } from "../types/typing.js";
import type { Id } from "@base/identity/id";
import { BindingRef } from "@core/bodies/structure";
import type { Type } from "../../tree/type.js";
import type { Link } from "./link.js";

export class Home {
    readonly type: Id<Type> | null;
    readonly field: uint32 | null;
    readonly explicitEnd: boolean;
    constructor(type: Id<Type> | null, field: uint32 | null, explicitEnd: boolean) {
        this.type = type;
        this.field = field;
        this.explicitEnd = explicitEnd;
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
        const field: uint32 | null = suspended && (rights.suspended || row.declaration === null) ? position : null;
        const release =
            field !== null ||
            rights.sharedCell ||
            rights.requiresBacking ||
            rights.partial ||
            rights.addressRequired ||
            rights.conditional;
        let form = contentType(link, row.type, row.mode);
        if (rights.sharedCell) {
            const box = link.runtime(runtimeBox);
            form = link.typeOf1(box, form);
        }
        if (field !== null || rights.conditional) {
            const keep = link.runtime(runtimeKeep);
            form = link.typeOf1(keep, form);
        }
        appendRow(result, new Home(form, field, release));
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
