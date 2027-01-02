import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ClassLayout } from "@core/storage/layout";
import { scalar } from "./union.js";
import { type borrow, move, type origins, type uint32 } from "@platform/core";
import type { Selection } from "@program/targets/publication/select";
import type { Program } from "@program/rows/program";
import { Releasing as Owners } from "@program/targets/releasing";
import { categoryOwner } from "@source/facts";
import { kindAbsence, kindCallable, kindInterface, kindNominal, kindUnion, produces } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

// A type of a Mojo library.
export function foreignClassName(program: Program, type: TypeId): string | null {
    const form = program.types.kind(type).same(kindNominal) ? program.classForm(type) : null;
    return form !== null && form.external !== null ? program.name(program.types.nominalOwner(type)) : null;
}

export function providerOwns(layout: ClassLayout): boolean {
    const category = layout.form.category;
    return category !== null && category.same(categoryOwner);
}

// A function value that has an environment to end.
function ownsEnvironment(selection: Selection, type: TypeId): boolean {
    return !selection.facts.environmentFree(type) && selection.facts.index.release(type);
}

// A provider ends each of its owners as one opaque value. A containing
// list or record must still schedule those ends in language order.
function countedTypes(program: Program, selection: Selection): Uint32Vector {
    let own = zeros(program.types.count());
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (program.types.at(type).open) {
            continue;
        }
        const kind = program.types.kind(type);
        const layout: borrow<ClassLayout | null> = program.classLayout(type);
        if (layout !== null && providerOwns(layout)) {
            own.replace(position, 1);
        }
        if (kind.same(kindCallable) && selection.facts.outside.gives(type)) {
            own.replace(position, 1);
        }
        if (
            kind.same(kindInterface) ||
            produces(kind) ||
            (kind.same(kindCallable) && ownsEnvironment(selection, type))
        ) {
            own.replace(position, 1);
        }
    }
    return move(own);
}

// A class, a record or a union of such types that copies implicitly.
function copiesItself(program: Program, type: TypeId): boolean {
    if (!program.types.kind(type).same(kindUnion)) {
        const laid = program.classLayout(type) !== null || program.recordLayout(type) !== null;
        return laid && program.implicit(type);
    }
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = program.types.member(type, i);
        const kind = program.types.kind(arm);
        if (!scalar(kind) && !kind.same(kindAbsence) && !copiesItself(program, arm)) {
            return false;
        }
    }
    return true;
}

// Which types have a planned release. Mojo releases all others by itself.
export class Releasing {
    // What the choice of the releases in the shared compiler asks.
    readonly owners: origins<Owners, selection>;
    // By type: one if its destructor is right, and the plan says when it runs.
    private readonly own: Uint32Vector;
    // A native container can call a destructor, but has no way to run a release of the program.
    readonly needsPlan: Uint32Vector;
    // By type: one if a value can contain others of its group at any depth.
    private readonly depth: Uint32Vector;

    constructor(program: Program, selection: Selection) {
        let own = countedTypes(program, selection);
        // Types that can own themselves are planned too, because the destructors of Mojo would call each other, and so is what owns them.
        const first = new Owners(program, selection.facts, own);
        let deep = zeros(program.types.count());
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            if (first.group(new Id<TypeRow>(position)) !== null) {
                deep.replace(position, 1);
            }
        }
        selection.facts.contents.owned().spread(deep);
        for (let position: uint32 = 0; position < deep.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (deep.at(position) === 0) {
                continue;
            }
            // A type that copies implicitly has no end, whatever its address leads to.
            if (!program.types.at(type).open && copiesItself(program, type)) {
                deep.replace(position, 0);
            } else {
                own.replace(position, 1);
            }
        }
        let depth = zeros(deep.count());
        for (let position: uint32 = 0; position < deep.count(); position += 1) {
            depth.replace(position, deep.at(position));
        }
        this.depth = move(depth);
        // These roots need ordered work. Remaining foreign values can
        // require storage to live until an end without imposing an order.
        for (let position: uint32 = 0; position < deep.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (first.has(type)) {
                deep.replace(position, 1);
            }
        }
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const layout: borrow<ClassLayout | null> = program.classLayout(new Id<TypeRow>(position));
            if (layout === null) {
                continue;
            }
            if (layout.form.external !== null) {
                own.replace(layout.type.position, 1);
            }
        }
        const owners = new Owners(program, selection.facts, own);
        let ended = zeros(program.types.count());
        for (let position: uint32 = 0; position < ended.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            // An aggregate whose only work is native storage has Mojo's own
            // destructor. Consume it once at the checked end of the whole.
            const native = owners.has(type) && deep.at(position) === 0;
            if (native || foreignClassName(program, type) !== null) {
                ended.replace(position, 1);
                deep.replace(position, 0);
            }
        }
        this.needsPlan = move(deep);
        this.own = move(ended);
        this.owners = move(owners);
    }

    has(type: TypeId): boolean {
        return this.owners.has(type);
    }
    requiresPlan(type: TypeId): boolean {
        return this.needsPlan.at(type.position) !== 0;
    }
    // Whether its end is one traversal: a value in it can contain such a value again.
    deep(type: TypeId): boolean {
        return this.depth.at(type.position) !== 0;
    }
    // Whether the destructor of Mojo does the release, at the moment that the plan says.
    whole(type: TypeId): boolean {
        return this.own.at(type.position) !== 0;
    }
    // Whether it can end with an error. Then what follows it has to be protected.
    throws(type: TypeId): boolean {
        return this.owners.throws(type);
    }
    // Whether the hook of the type can, without what the parts do.
    hookThrows(type: TypeId): boolean {
        return this.owners.hookThrows(type);
    }
    // The types that can own each other at any depth have one number. Null for all others.
    group(type: TypeId): uint32 | null {
        return this.owners.group(type);
    }
}
