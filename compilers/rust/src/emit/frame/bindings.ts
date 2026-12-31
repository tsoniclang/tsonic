import { RustNames, publicIdentifier } from "../../selection/names.js";
import type { Binding, SelectedBody, Storage as SharedStorage } from "@program/targets/control/bodies";
import { type List, appendRow, createList, rowAt, rowCount } from "@platform/list";
import { type borrow, move, type mut, type uint32 } from "@platform/core";
import { LocalName, Member, Binding as Name } from "../../tree/binding.js";
import { Id } from "@base/identity/id";
import { BindingRef } from "@core/bodies/structure";
import type { Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import type { Layout } from "../../layout/layout.js";
import type { Program } from "@program/rows/program";

// The interval is the native routine, including its input homes and all selected branches.
// A substituted home or a capture has no declaration of its own.
export function spellings(tree: mut<Tree>, first: uint32): void {
    let names = new RustNames();
    for (const word of ["Ok", "Err", "None", "Some", "drop"]) {
        names.occupy("", word);
    }
    for (let i = first; i < tree.bindings.count(); i += 1) {
        const id = new Id<Name>(i);
        const row = tree.bindings.at(id);
        if (row.capture !== null || tree.receiver(id) || tree.inlined(id)) {
            continue;
        }
        const source = row.local;
        if (source !== null && source.authored) {
            names.occupy("", source.word);
        } else {
            names.reserve("", row.suggestion);
        }
    }
    for (let i = first; i < tree.bindings.count(); i += 1) {
        const id = new Id<Name>(i);
        let row = tree.bindings.at(id);
        const source = row.local;
        if (row.capture !== null || tree.receiver(id) || tree.inlined(id) || (source !== null && source.authored)) {
            continue;
        }
        row.spelling = names.generated("", row.suggestion, row.firstSuffix);
        tree.bindings.replace(id, row);
    }
}

export class Home {
    readonly explicitEnd: boolean;

    readonly guardedLoan: boolean;

    constructor(explicitEnd: boolean, guardedLoan: boolean) {
        this.guardedLoan = guardedLoan;
        this.explicitEnd = explicitEnd;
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
    const captures: borrow<List<BindingRef>> = body.signature.captures;
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const id = new BindingRef(body.owner, i);
        const row = binding(body, id);
        const store: borrow<SharedStorage> = row.storage;
        const explicitEnd = row.mode.owned() && layout.ends(row.type);
        const word = row.name;
        const name = word === null ? null : new LocalName(publicIdentifier(word), row.declaration === null, true);
        let member: Member | null = null;
        if (environment !== null) {
            for (let j: uint32 = 0; j < rowCount(captures); j += 1) {
                if (rowAt(captures, j).position === i) {
                    member = new Member(environment, j);
                    break;
                }
            }
        }
        const optional = member === null ? store.conditional && explicitEnd : store.movesOutOfCapture;
        let target = new Name(null, name, optional, member);
        target.suggestion = row.suggestion;
        target.firstSuffix = row.firstSuffix;
        target.rebound =
            !optional &&
            member === null &&
            name !== null &&
            name.input &&
            row.mutable &&
            row.mode.owned() &&
            layout.lifetime(row.type);
        const home = tree.bindings.add(target);
        if (layout.pointer(row.type, row.mode)) {
            tree.markReference(home);
        }
        appendRow(result, new Home(explicitEnd, optional && member === null && layout.lifetime(row.type)));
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

export function inputHome(tree: mut<Tree>, value: Id<Expression>): Id<Name> {
    const name = tree.bindings.add(new Name(null, null, false, null));
    if (tree.isReference(value)) {
        tree.markReference(name);
    }
    return name;
}
