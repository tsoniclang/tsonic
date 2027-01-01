import { LocalHome } from "../../tree/choices.js";
import { Call, type ExpressionKind } from "@core/bodies/expressions";
import type { InstanceKey } from "@core/storage/key";
import type { Invocation, Target } from "@program/targets/control/bodies";
import type { Use, Suspension } from "@program/targets/control/events";
import { Temporary } from "../../tree/binding.js";
import { startsAt, sliceUnits, unitLength } from "@platform/strings";
import { Error } from "@platform/core";
import { type Suggestion, valueRole } from "@program/targets/selection/suggestions";
import { type PassingMode, readPassing } from "@types/rows/type-rows";
import { PairIndex } from "@base/identity/pair-index";
import { RustNames, valueWord } from "../../selection/names.js";
import type { Binding, SelectedBody, Storage as SharedStorage } from "@program/targets/control/bodies";
import { type List, appendRow, createList, rowAt, rowCount } from "@platform/list";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { LocalName, Member, Binding as Name } from "../../tree/binding.js";
import { Id } from "@base/identity/id";
import { concat } from "../../platform/format.js";
import { BindingRef, type ExpressionRef } from "@core/bodies/structure";
import type { Expression } from "../../tree/expression.js";
import type { Source } from "./source.js";
import type { Tree } from "../../tree/tree.js";
import type { Layout } from "../../layout/layout.js";
import type { Program } from "@program/rows/program";

export class Origins {
    private keys: PairIndex;
    private rows: List<ExpressionRef>;
    private suggestions: List<Suggestion>;

    constructor() {
        this.keys = new PairIndex();
        this.rows = createList<ExpressionRef>();
        this.suggestions = createList<Suggestion>();
    }
    add(this: mut<Origins>, id: Id<Name>, origin: ExpressionRef): void {
        this.keys.insert(id.position, 0, rowCount(this.rows));
        appendRow(this.rows, origin);
    }
    suggest(this: mut<Origins>, id: Id<Name>, names: Suggestion): void {
        this.keys.insert(id.position, 1, rowCount(this.suggestions));
        appendRow(this.suggestions, names);
    }
    narrow(this: mut<Origins>, id: Id<Name>, subject: Id<Name>, reads: uint32): void {
        this.keys.insert(id.position, 2, subject.position);
        this.keys.insert(id.position, 3, reads);
    }

    narrowed(tree: Tree, names: mut<RustNames>, at: uint32): string | null {
        const subject = this.keys.lookup(at, 2);
        if (subject === null) {
            return null;
        }
        const id = new Id<Name>(subject);
        const row = tree.bindings.at(id);
        const source = row.local;
        if (
            source === null ||
            !source.authored ||
            row.capture !== null ||
            row.manual ||
            row.redirected ||
            row.parts !== null ||
            tree.inlined(id) ||
            tree.receiver(id)
        ) {
            return null;
        }
        const reads = this.keys.lookup(at, 3);
        if (reads !== null && !tree.mixed(id) && tree.reads(id) === reads) {
            return source.word;
        }
        const word: borrow<string> = source.word;
        const stem = startsAt(word, 0, "r#") ? (sliceUnits(word, 2, unitLength(word)) ?? word) : word;
        return names.available(concat("present_", stem));
    }

    suggested(at: uint32): Suggestion | null {
        const row = this.keys.lookup(at, 1);
        return row === null ? null : rowAt(this.suggestions, row);
    }
    get(at: uint32): ExpressionRef | null {
        const row = this.keys.lookup(at, 0);
        return row === null ? null : rowAt(this.rows, row);
    }
}

// Keep selection facts in the emitter. The tree retains only the chosen Rust identifier.
function suggestedWord(
    page: Source | null,
    homes: uint32,
    origins: Origins | null,
    at: uint32,
    choice: uint32,
): string | null {
    if (page === null) {
        return null;
    }
    const word = sourceOf(page.body, homes, origins, at, choice);
    return word === null ? null : valueWord(word, page.layout.styleNames);
}

function sourceOf(
    body: SelectedBody | null,
    homes: uint32,
    origins: Origins | null,
    at: uint32,
    choice: uint32,
): string | null {
    if (body === null || origins === null) {
        return null;
    }
    if (at >= homes && at - homes < rowCount(body.bindings)) {
        return localWord(body.binding(new BindingRef(body.owner, at - homes)).names, choice);
    }
    const projected = origins.suggested(at);
    if (projected !== null) {
        return localWord(projected, choice);
    }
    const origin = origins.get(at);
    return origin === null ? null : localWord(body.expression(origin).names, choice);
}

export function primaryWord(choices: Suggestion): string {
    const word = localWord(choices, 0);
    if (word === null) {
        throw new Error("Empty Rust binding suggestion");
    }
    return word;
}

export function localWord(choices: Suggestion, position: uint32): string | null {
    if (position >= choices.count()) {
        return null;
    }
    const exact = choices.authored(position);
    if (exact !== null) {
        return exact;
    }
    const words = choices.words(position);
    let result = "";
    for (let i: uint32 = 0; i < rowCount(words); i += 1) {
        const word = rowAt(words, i);
        result = i === 0 ? word : concat(result, concat("_", word));
    }
    return result === "" ? null : result;
}

// The interval is the native routine, including its input homes and all selected branches.
// A substituted home or a capture has no declaration of its own.
function localFunctions(names: mut<RustNames>, page: Source): void {
    const id = page.body.id;
    if (!is<Id<InstanceKey>>(id) || !page.layout.routines.has(id)) {
        return;
    }
    const module = page.layout.routines.at(id).module;
    for (let i: uint32 = 0; i < page.body.expressionCount(); i += 1) {
        const ref = page.body.expressionRef(i);
        const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(ref).kind;
        if (is<Call<Use, Invocation>>(kind)) {
            const target: borrow<Target> = kind.target.target;
            if (is<Id<InstanceKey>>(target) && page.layout.routines.has(target)) {
                const item = page.layout.routines.at(target);
                if (item.owner === null && item.module === module) {
                    names.occupy("", item.name);
                }
            }
        }
    }
}

export function spellings(
    tree: mut<Tree>,
    first: uint32,
    page: Source | null,
    homes: uint32,
    origins: Origins | null,
): void {
    const fallback = primaryWord(valueRole.names(null));
    let names = new RustNames();
    names.occupy("", "Ok");
    names.occupy("", "Err");
    names.occupy("", "None");
    names.occupy("", "Some");
    names.occupy("", "drop");
    if (page !== null) {
        localFunctions(names, page);
    }
    let caller = false;
    for (let i = first; i < tree.bindings.count(); i += 1) {
        const id = new Id<Name>(i);
        const row = tree.bindings.at(id);
        if (row.capture !== null || tree.receiver(id) || (tree.inlined(id) && !row.redirected)) {
            continue;
        }
        const source = row.local;
        if (source !== null && source.authored) {
            names.occupy("", source.word);
        } else if (source !== null) {
            if (!caller) {
                names.reserve("", source.word);
                caller = true;
            }
        } else {
            names.reserve("", suggestedWord(page, homes, origins, i, 0) ?? row.wanted ?? fallback);
        }
    }
    let executor: string | null = null;
    // A staging slot may disappear entirely. Give surviving uses first
    // choice, without losing protection for an authored name.
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        for (let i = first; i < tree.bindings.count(); i += 1) {
            const id = new Id<Name>(i);
            let row = tree.bindings.at(id);
            const source = row.local;
            if (
                row.capture !== null ||
                tree.receiver(id) ||
                (tree.inlined(id) && !row.redirected) ||
                (source !== null && source.authored)
            ) {
                continue;
            }
            const unread = source === null && tree.reads(id) === 0 && !tree.observedName(id);
            if (unread !== (pass === 1)) {
                continue;
            }
            if (source !== null && executor !== null) {
                row.spelling = executor;
            } else {
                const primary =
                    source !== null
                        ? source.word
                        : (suggestedWord(page, homes, origins, i, 0) ?? row.wanted ?? fallback);
                const payload = origins === null ? null : origins.narrowed(tree, names, i);
                let word = payload ?? names.available(primary);
                for (let choice: uint32 = 1; source === null && word === null; choice += 1) {
                    const alternative = suggestedWord(page, homes, origins, i, choice);
                    if (alternative === null) {
                        break;
                    }
                    word = names.available(alternative);
                }
                row.spelling = word ?? names.claim("", primary);
                if (source !== null) {
                    executor = row.spelling;
                }
            }
            tree.bindings.replace(id, row);
        }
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

export function localMode(layout: Layout, row: Binding): PassingMode {
    return row.lendInitial &&
        row.mode.owned() &&
        !layout.ends(row.type) &&
        (layout.pointer(row.type, readPassing) || layout.viewAddress(row.type))
        ? readPassing
        : row.mode;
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
    let locals = new RustNames();
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const word = rowAt(body.bindings, i).name;
        if (word !== null) {
            locals.reserve("", word);
        }
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const id = new BindingRef(body.owner, i);
        const row = binding(body, id);
        const store: borrow<SharedStorage> = row.storage;
        const explicitEnd = row.mode.owned() && layout.ends(row.type);
        const word = row.name;
        const name =
            word === null
                ? null
                : new LocalName(
                      locals.styled(
                          "",
                          word,
                          valueWord(word, layout.styleNames),
                          layout.styleNames ? "_value" : "Value",
                      ),
                      row.declaration === null,
                      true,
                  );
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
        target.rebound =
            !optional &&
            member === null &&
            name !== null &&
            name.input &&
            row.mutable &&
            row.mode.owned() &&
            layout.lifetime(row.type);
        const home = tree.bindings.add(target);
        if (
            layout.referenceBinding(body.number, i) ||
            (!layout.valueBinding(body.number, i) && layout.pointer(row.type, localMode(layout, row)))
        ) {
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
    retainReference(tree, name, value);
    return name;
}

export function retainReference(tree: mut<Tree>, name: Id<Name>, value: Id<Expression>): void {
    if (tree.isReference(value)) {
        tree.markReference(name);
    }
}

export function referenceHome(tree: mut<Tree>, hint: string): Id<Name> {
    const name = tree.bindings.add(new Name(null, new Temporary(new LocalHome(), hint), false, null));
    tree.markReference(name);
    return name;
}
