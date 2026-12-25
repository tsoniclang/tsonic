import { Circles } from "../../base/order/circles.js";
import { Graph } from "../../base/order/graph.js";
import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { ClassLayout, Field } from "../../core/storage/layout.js";
import { type borrow, move, type mut, type uint32 } from "../../platform/core.js";
import { kindArray, kindAtomic, kindCallable, kindGuard, kindInterface, kindMutex, kindShared, kindRecord, kindUnion, kindWeak, kindSlice,
    grows, produces } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";

// The edges between types, while they are collected. They go from a type to the types that contain it.
class Containers {
    // Only through what a value owns.
    owned: Graph;
    // Also through a loan, and through a `Weak` or a `Guard`, which refer to something without owning it.
    named: Graph;
    reads: Uint32Vector;
    changes: Uint32Vector;
    functions: Uint32Vector;
    interfaces: Uint32Vector;

    constructor(count: uint32) {
        this.owned = new Graph(count);
        this.named = new Graph(count);
        this.reads = zeros(count);
        this.changes = zeros(count);
        this.functions = zeros(count);
        this.interfaces = zeros(count);
    }

    private own(this: mut<Containers>, type: uint32, part: TypeId): void {
        this.owned.connect(part.position, type);
        this.named.connect(part.position, type);
    }

    private lend(this: mut<Containers>, type: uint32, part: TypeId, changes: boolean): void {
        this.named.connect(part.position, type);
        if (changes) this.changes.replace(type, 1);
        else this.reads.replace(type, 1);
    }

    layout(this: mut<Containers>, program: Program, layout: ClassLayout): void {
        for (let position: uint32 = 0; position < layout.fields.count; position += 1) {
            const field = program.rows.fields.at(program.rows.pool.at<Field>(layout.fields, position));
            if (field.content.owned()) this.own(layout.type.position, field.type);
            else this.lend(layout.type.position, field.type, field.content.mutable());
        }
    }

    add(this: mut<Containers>, types: Types, type: TypeId): void {
        const at = type.position;
        const kind = types.kind(type);
        if (kind.same(kindCallable)) this.functions.replace(at, 1);
        else if (kind.same(kindInterface)) this.interfaces.replace(at, 1);
        else if (kind.same(kindUnion) || kind.same(kindRecord)) {
            for (let part: uint32 = 0; part < types.partCount(type); part += 1) this.own(at, types.part(type, part));
        } else if (grows(kind)) {
            for (let slot: uint32 = 0; slot < types.argumentCount(type); slot += 1) this.own(at, types.argument(type, slot));
        } else if (kind.same(kindArray) || kind.same(kindShared) || kind.same(kindMutex) || kind.same(kindAtomic) || produces(kind)) this.own(at, types.argument(type, 0));
        else if (kind.same(kindWeak) || kind.same(kindSlice)) this.named.connect(types.argument(type, 0).position, at);
        // It has a loan of its mutex.
        else if (kind.same(kindGuard)) this.lend(at, types.argument(type, 0), false);
    }
}

// What a value of a closed type contains.
export class TypeContents {
    private readonly found: Containers;
    private readonly circles: Circles;

    constructor(program: Program) {
        const types: borrow<Types> = program.types;
        let found = new Containers(types.count());
        for (let position: uint32 = 0; position < types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (!types.open(type)) found.add(types, type);
        }
        for (let position: uint32 = 0; position < program.rows.classes.count(); position += 1) {
            found.layout(program, program.rows.classes.at(new Id<ClassLayout>(position)));
        }
        found.named.spread(found.reads);
        found.named.spread(found.changes);
        found.owned.spread(found.functions);
        found.owned.spread(found.interfaces);
        this.circles = new Circles(found.owned);
        this.found = move(found);
    }

    // A loan for reading or for change, also one inside of what another loan refers to. A target that writes the origin of
    // a loan into a type writes it for each of these types.
    reads(type: TypeId): boolean { return this.found.reads.at(type.position) !== 0; }
    changes(type: TypeId): boolean { return this.found.changes.at(type.position) !== 0; }

    // The value owns a function or an interface value. Both can hide loans that the type does not show.
    functions(type: TypeId): boolean { return this.found.functions.at(type.position) !== 0; }
    interfaces(type: TypeId): boolean { return this.found.interfaces.at(type.position) !== 0; }

    // The group of types that contain each other, or null if a value of the type owns no other value of it. A field leads
    // back to its class if the type of the field has the same group.
    group(type: TypeId): uint32 | null { return this.circles.of(type.position); }

    // From each type to those that own a value of it.
    owned(): borrow<Graph> { return this.found.owned; }
    // The same, and also to those that have a loan of it or refer to it without owning it.
    named(): borrow<Graph> { return this.found.named; }
}
