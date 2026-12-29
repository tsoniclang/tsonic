import { pointer } from "../../layout/loan.js";
import type { Storage as SharedStorage } from "@program/targets/control/bodies";
import { is } from "@platform/core";
import { AsyncSequence, SequenceBody } from "@program/targets/control/bodies";
import { needsFrame } from "../routine.js";
import { rowAt, rowCount, appendRow, createList } from "@platform/list";
import { move } from "@platform/core";
import { Forms, contentType } from "../types/typing.js";
import { Binding as Name, LocalName, Member } from "../../tree/binding.js";

import type { Id } from "@base/identity/id";
import { BindingRef } from "@core/bodies/structure";
import type { borrow, mut, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";
import { Type } from "../../tree/type.js";
import type { Tree } from "../../tree/tree.js";
import type { Layout } from "../../layout/layout.js";
import type { Program } from "@program/rows/program";

export class Home {
    readonly type: Id<Type> | null;
    readonly field: uint32 | null;
    readonly explicitEnd: boolean;

    readonly vacant: boolean;
    constructor(type: Id<Type> | null, field: uint32 | null, explicitEnd: boolean, vacant: boolean) {
        this.type = type;
        this.field = field;
        this.explicitEnd = explicitEnd;
        this.vacant = vacant;
    }
}

export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    return body.binding(id);
}

export function homes(
    tree: mut<Tree>,
    program: Program,
    layout: Layout,
    body: SelectedBody,
    environment: Id<Name> | null,
): List<Home> {
    let result = createList<Home>();
    let next: uint32 = 0;
    const forms = new Forms(program, layout);
    const captures: borrow<List<BindingRef>> = body.signature.captures;
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const id = new BindingRef(body.owner, i);
        const row = binding(body, id);
        const store: borrow<SharedStorage> = row.storage;
        const field = store.suspended && needsFrame(body) && is<SequenceBody | AsyncSequence>(body.form) ? next : null;
        if (field !== null) {
            next += 1;
        }
        const type = contentType(tree, forms, row.type, row.mode, false);
        const vacant = store.replacesInput && layout.ends(row.type) && !layout.drops(program, row.type);
        let item = type === null ? null : tree.types.add(type);
        if (vacant && type !== null && type.inner !== null) {
            const slot = tree.types.add(new Type("Option", type.inner, null, null));
            item = tree.types.add(new Type("&mut", slot, null, null));
        }
        const explicitEnd = row.mode.owned() && layout.ends(row.type);
        const word = row.name;
        const name = word === null ? null : new LocalName(word, row.declaration === null, true);
        let member: Member | null = null;
        if (environment !== null) {
            for (let j: uint32 = 0; j < rowCount(captures); j += 1) {
                if (rowAt(captures, j).position === i) {
                    member = new Member(environment, j);
                    break;
                }
            }
        }
        const home = tree.bindings.add(new Name(null, name, store.conditional && explicitEnd, member));
        if (pointer(program, row.type, row.mode, layout)) {
            tree.markReference(home);
        }
        appendRow(result, new Home(item, field, explicitEnd, vacant));
    }
    return move(result);
}

export function retained(body: SelectedBody, storage: List<Home>): List<BindingRef> {
    let result = createList<BindingRef>();
    for (let i: uint32 = 0; i < rowCount(storage); i += 1) {
        if (rowAt(storage, i).explicitEnd) {
            appendRow(result, new BindingRef(body.owner, i));
        }
    }
    return move(result);
}
