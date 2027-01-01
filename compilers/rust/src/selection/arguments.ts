import { rolePointer, roleSimdPacked } from "@source/facts";
import type { ClassLayout } from "@core/storage/layout";
import { is, move, type borrow, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { Providers } from "./links.js";
import { Refusal, siteOf } from "@program/targets/refusal";
import { kindSlice, kindStaticValue } from "@types/domains/domains";
import { zeros } from "@base/identity/uint32-vector";
import { IdList } from "@base/identity/list";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { bindingType, copiedHandle, type TypeContents } from "@program/types/type-contents";
import { concat, decimal } from "../platform/format.js";
import type { OutputStructs } from "./structs.js";

// A string denotes an external class. A number is the program position of
// one closed external function, independent of the order of selection.
export class TypeBound {
    readonly id: string | uint32;
    readonly position: uint32;
    readonly trait: string;
    readonly path: List<uint32>;
    readonly actual: boolean;

    constructor(
        id: string | uint32,
        position: uint32,
        trait: owned<string>,
        path: owned<List<uint32>>,
        actual: boolean,
    ) {
        this.id = id;
        this.position = position;
        this.trait = trait;
        this.path = move(path);
        this.actual = actual;
    }
}

export class Bounds {
    cloneOn: List<TypeBound>;
    required: List<TypeBound>;
    private owners: List<string>;
    private traits: List<string>;

    constructor() {
        this.cloneOn = createList<TypeBound>();
        this.required = createList<TypeBound>();
        this.owners = createList<string>();
        this.traits = createList<string>();
    }

    trait(this: mut<Bounds>, id: string, name: string): void {
        appendRow(this.owners, id);
        appendRow(this.traits, name);
    }

    conforms(id: string, name: string): boolean {
        for (let i: uint32 = 0; i < rowCount(this.owners); i += 1) {
            if (rowAt(this.owners, i) === id && rowAt(this.traits, i) === name) {
                return true;
            }
        }
        return false;
    }
}

function argument(program: Program, row: External, bound: TypeBound): TypeId | null {
    if (bound.actual) {
        const actuals = row.application.actuals;
        if (bound.position >= actuals.count) {
            return null;
        }
        return program.at(actuals, bound.position);
    }
    const inputs = row.signature.inputs;
    if (bound.position > inputs.count) {
        return null;
    }
    const type =
        bound.position === inputs.count ? row.signature.result : program.input(program.at(inputs, bound.position)).type;
    return bindingType(program, type, bound.path);
}

// The language checker owns copy permission. Rust Copy additionally
// requires an actual bitwise representation. Passing a value to a generic
// Rust owner cannot transfer a Tsonic release schedule to its destructor.
function cloneable(program: Program, layout: Layout, type: TypeId, id: string, bounds: Bounds): boolean {
    if (bounds.conforms(id, "core::clone::Clone") || bounds.conforms(id, "core::marker::Copy")) {
        return true;
    }
    let conditional = false;
    for (let i: uint32 = 0; i < rowCount(bounds.cloneOn); i += 1) {
        const bound: borrow<TypeBound> = rowAt(bounds.cloneOn, i);
        const owner = bound.id;
        if (!is<string>(owner) || owner !== id) {
            continue;
        }
        if (bound.position >= program.types.argumentCount(type)) {
            return false;
        }
        const part = program.types.argument(type, bound.position);
        if (!satisfies(program, layout, part, bound.trait, bounds)) {
            return false;
        }
        conditional = true;
    }
    return conditional;
}

export function satisfies(program: Program, layout: Layout, type: TypeId, trait: string, bounds: Bounds): boolean {
    const kind = program.types.kind(type);
    if (kind.same(kindStaticValue)) {
        return false;
    }
    const row: borrow<ClassLayout | null> = program.classLayout(type);
    const id = row === null ? null : row.form.external;
    const role = row === null ? null : row.form.runtime;
    if ((trait === "core::marker::Send" || trait === "core::marker::Sync") && program.threadBound(type)) {
        return false;
    }
    if (rolePointer.same(role)) {
        if (trait === "core::marker::Copy" || trait === "core::clone::Clone") {
            return program.implicit(type);
        }
        return trait === "core::cmp::PartialEq" || trait === "core::marker::Sized" || trait === "'static";
    }
    if (id !== null && (trait === "core::marker::Copy" || trait === "core::clone::Clone")) {
        if (roleSimdPacked.same(role)) {
            return program.implicit(type) && layout.bitwise(type);
        }
        return (
            program.implicit(type) &&
            (trait === "core::clone::Clone" ? cloneable(program, layout, type, id, bounds) : bounds.conforms(id, trait))
        );
    }
    // Rustdoc evidence for a native type cannot grant a language capability.
    if (trait === "core::marker::Send" || trait === "core::marker::Sync") {
        const proved = trait === "core::marker::Send" ? program.sendable(type) : program.shareable(type);
        return proved && (id === null || bounds.conforms(id, trait));
    }
    if (id !== null && bounds.conforms(id, trait)) {
        return true;
    }
    if (trait === "core::marker::Sized") {
        return !kind.same(kindSlice);
    }
    if (trait === "core::marker::Copy") {
        return layout.bitwise(type);
    }
    if (trait === "core::clone::Clone") {
        return program.implicit(type);
    }
    if (trait === "'static") {
        return layout.independent(type);
    }
    return false;
}

// A trait can constrain a witness that never arrives as a value.
// Follow the owned parts of the call, stopping at copied identities.
function transfers(program: Program, layout: Layout, row: External, type: TypeId): boolean {
    const inputs = row.signature.inputs;
    let work = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        const input = program.input(program.at(inputs, i));
        if (input.content.owned()) {
            work.append(input.type);
        }
    }
    const contents: borrow<TypeContents> = layout.selection.facts.contents;
    let seen = zeros(program.types.count());
    for (let i: uint32 = 0; i < work.count(); i += 1) {
        const next = work.at(i);
        if (seen.at(next.position) !== 0 || copiedHandle(program, next)) {
            continue;
        }
        if (next.same(type)) {
            return true;
        }
        seen.replace(next.position, 1);
        for (let j = contents.first(next); j !== 0; j = contents.next(j)) {
            const edge = contents.edge(j);
            if (edge.owned) {
                work.append(edge.type);
            }
        }
    }
    return false;
}

function releaseProblem(position: uint32): string {
    return concat(
        "Native type argument ",
        concat(
            decimal(position + 1),
            " needs planned release. Rust cannot prove the type stores no such value. Expose a wrapper without this parameter.",
        ),
    );
}

function problem(
    program: Program,
    layout: Layout,
    type: TypeId | null,
    bound: TypeBound,
    bounds: Bounds,
): string | null {
    if (type === null) {
        return concat("Missing native parameter ", decimal(bound.position));
    }
    if (satisfies(program, layout, type, bound.trait, bounds)) {
        return null;
    }
    const row: borrow<ClassLayout | null> = program.classLayout(type);
    const name = row === null ? concat("argument ", decimal(bound.position)) : row.name;
    return concat(name, concat(" requires ", bound.trait));
}

// The provider owns only what the checked fields retain. In particular,
// a private loan is not an obligation to end the borrowed value.
function retained(layout: Layout, type: TypeId): boolean {
    const contents: borrow<TypeContents> = layout.selection.facts.contents;
    for (let i = contents.first(type); i !== 0; i = contents.next(i)) {
        const edge = contents.edge(i);
        if (edge.owned && layout.selection.facts.endWork(edge.type)) {
            return true;
        }
    }
    return false;
}

export function checkArguments(
    program: Program,
    layout: Layout,
    providers: Providers,
    structs: OutputStructs,
    bounds: Bounds,
): Refusal | null {
    for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
        const type = structs.types.at(i);
        const row: borrow<ClassLayout | null> = program.classLayout(type);
        if (row === null) {
            continue;
        }
        const external = row.form.external;
        if (external === null) {
            continue;
        }
        if (row.form.compares && !satisfies(program, layout, type, "core::cmp::PartialEq", bounds)) {
            return new Refusal(
                "RUST_LINK",
                concat(row.name, " requires Rust PartialEq for native identity"),
                siteOf(program, row.origin),
            );
        }
        // An explicit native declaration supplies the semantics of the
        // copy. The representation must also implement the operation.
        if (program.implicit(type) && !satisfies(program, layout, type, "core::clone::Clone", bounds)) {
            return new Refusal(
                "RUST_LINK",
                concat(row.name, " requires Rust Clone for its copy contract"),
                siteOf(program, row.origin),
            );
        }
        if (!copiedHandle(program, type) && retained(layout, type)) {
            const reason = concat(row.name, ": Rust Drop cannot perform the planned release of a retained item");
            return providers.classProblem(program, layout.selection, type, reason);
        }
        const count = program.types.argumentCount(type);
        for (let j: uint32 = 0; j < rowCount(bounds.required); j += 1) {
            const bound: borrow<TypeBound> = rowAt(bounds.required, j);
            const id = bound.id;
            if (!is<string>(id) || id !== external) {
                continue;
            }
            const part = bound.position < count ? program.types.argument(type, bound.position) : null;
            const issue = problem(program, layout, part, bound, bounds);
            if (issue !== null) {
                return new Refusal("RUST_LINK", issue, siteOf(program, row.origin));
            }
        }
    }
    for (let i: uint32 = 0; i < providers.externals.count(); i += 1) {
        const key = providers.externals.at(i);
        const row = program.external(key);
        for (let j: uint32 = 0; j < rowCount(bounds.required); j += 1) {
            const bound: borrow<TypeBound> = rowAt(bounds.required, j);
            const id = bound.id;
            if (!is<uint32>(id) || id !== key.position) {
                continue;
            }
            const part = argument(program, row, bound);
            const issue =
                bound.actual &&
                part !== null &&
                layout.selection.facts.endWork(part) &&
                transfers(program, layout, row, part)
                    ? releaseProblem(bound.position)
                    : problem(program, layout, part, bound, bounds);
            if (issue !== null) {
                return new Refusal("RUST_LINK", issue, siteOf(program, rowAt(providers.origins, i)));
            }
        }
    }
    return null;
}
