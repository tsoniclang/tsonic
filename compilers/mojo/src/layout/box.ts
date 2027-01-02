import { Circles } from "@base/order/circles";
import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeContents } from "@program/types/type-contents";
import { kindArray, kindRecord, kindUnion } from "@types/domains/domains";
import type { Types } from "@types/formation/formation";
import { carrierUnsafeCell } from "@types/rows/carrier";
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { genericClass, ownStruct } from "./class.js";
import type { Generics } from "./generic/classes.js";
import type { Fields } from "./generic/fields.js";

// Mojo must break physical cycles only along parts that shared places inline.
export function placesOf(count: uint32, contents: TypeContents): Graph {
    let graph = new Graph(count);
    for (let position: uint32 = 0; position < count; position += 1) {
        const type = new Id<TypeRow>(position);
        for (let cursor = contents.first(type); cursor !== 0; cursor = contents.next(cursor)) {
            const edge = contents.edge(cursor);
            if (edge.inline) {
                graph.connect(edge.type.position, position);
            }
        }
    }
    return move(graph);
}

const armPlain: uint32 = 0;
const armBoxed: uint32 = 1;
const armAsks: uint32 = 2;

// What the declared fields of each class have in place.
class Parts {
    private readonly program: borrow<Program, program>;
    private readonly generics: borrow<Generics, generics>;
    private readonly fields: borrow<Fields, fields>;
    // By class and parameter: it is in place, and it is there without a union around it.
    private stored: PairIndex;
    private direct: PairIndex;

    constructor(program: Program, generics: Generics, fields: Fields) {
        this.program = program;
        this.generics = generics;
        this.fields = fields;
        this.stored = new PairIndex();
        this.direct = new PairIndex();
    }

    // The type of a field as its class declares it.
    field(type: TypeId, position: uint32): TypeId {
        return genericClass(this.program, type)
            ? this.fields.declared(type, position)
            : this.fields.at(type, position).type;
    }

    marks(): uint32 {
        return this.stored.count() + this.direct.count();
    }

    keeps(type: TypeId, position: uint32, bare: boolean): boolean {
        const first = this.generics.first(type).position;
        return (bare ? this.direct : this.stored).lookup(first, position) !== null;
    }

    // The parameters that the fields of a class have in place.
    enter(this: mut<Parts>, owner: TypeId): void {
        const parameters = this.generics.parameters(owner);
        for (let i: uint32 = 0; i < this.fields.count(owner); i += 1) {
            if (!this.fields.at(owner, i).content.owned()) {
                continue;
            }
            const inside = this.field(owner, i);
            for (let j: uint32 = 0; j < parameters.count(); j += 1) {
                const parameter = parameters.at(j);
                if (this.reaches(inside, parameter, false)) {
                    this.stored.insert(owner.position, j, 1);
                }
                if (this.reaches(inside, parameter, true)) {
                    this.direct.insert(owner.position, j, 1);
                }
            }
        }
    }

    private reaches(type: TypeId, parameter: TypeId, bare: boolean): boolean {
        const types: borrow<Types> = this.program.types;
        if (!types.open(type)) {
            return false;
        }
        if (is<Variable>(types.at(type).shape)) {
            return type.same(parameter);
        }
        for (let i: uint32 = 0; i < this.count(type, bare); i += 1) {
            const inside = this.part(type, i);
            if (inside !== null && this.holds(type, i, bare) && this.reaches(inside, parameter, bare)) {
                return true;
            }
        }
        return false;
    }

    // The types that a type has in place by its own form: the alternatives, the fields of a record, the element of an array,
    // and the arguments of a class.
    count(type: TypeId, bare: boolean): uint32 {
        const types: borrow<Types> = this.program.types;
        const kind = types.kind(type);
        if (kind.same(kindUnion)) {
            return bare ? 0 : types.memberCount(type);
        }
        const carrier = types.carrier(type);
        if (carrier !== null) {
            return carrier.kind.same(carrierUnsafeCell) ? 1 : 0;
        }
        if (kind.same(kindArray)) {
            return 1;
        }
        return kind.same(kindRecord) || genericClass(this.program, type) ? types.argumentCount(type) : 0;
    }

    part(type: TypeId, position: uint32): TypeId | null {
        const types: borrow<Types> = this.program.types;
        if (types.kind(type).same(kindUnion)) {
            return types.member(type, position);
        }
        const carrier = types.carrier(type);
        return carrier !== null ? carrier.element : types.argument(type, position);
    }

    holds(type: TypeId, position: uint32, bare: boolean): boolean {
        if (this.program.types.kind(type).same(kindRecord)) {
            return this.program.types.fieldAccess(type, position).owned();
        }
        return !genericClass(this.program, type) || this.keeps(type, position, bare);
    }
}

// The types that would contain themselves in place. As an arm of a union such a value is in a block, in every union. The
// declared fields decide, so the form does not depend on the applications that a program reaches: a class whose fields lead
// back to it is always such a type, and a class that stores a parameter in place is one where its argument is one.
export class Boxes {
    // By type: one of the three forms.
    private forms: Uint32Vector;

    constructor(program: Program, generics: Generics, fields: Fields) {
        const count = program.types.count();
        let parts = new Parts(program, generics, fields);
        let last: uint32 = 0xffff_ffff;
        while (parts.marks() !== last) {
            last = parts.marks();
            for (let i: uint32 = 0; i < count; i += 1) {
                const type = new Id<TypeRow>(i);
                if (genericClass(program, type) && generics.first(type).same(type)) {
                    parts.enter(type);
                }
            }
        }
        let graph = new Graph(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            const named = ownStruct(program, type) && program.classForm(type) !== null;
            if (!named || !generics.first(type).same(type)) {
                continue;
            }
            for (let j: uint32 = 0; j < fields.count(type); j += 1) {
                if (fields.at(type, j).content.owned()) {
                    const inside = parts.field(type, j);
                    connect(program, generics, parts, graph, type, inside);
                }
            }
        }
        const circles = new Circles(graph);
        this.forms = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            const form = formOf(program, generics, parts, circles, type);
            this.forms.replace(i, form);
        }
    }

    // Whether an arm of this type is in a block of its own.
    has(arm: TypeId): boolean {
        return this.forms.at(arm.position) === armBoxed;
    }

    // Whether Mojo decides it for each application: ArmOf[T].
    asks(arm: TypeId): boolean {
        return this.forms.at(arm.position) === armAsks;
    }
}

// An edge from each class that a field names in place to the class with the field.
function connect(
    program: Program,
    generics: Generics,
    parts: Parts,
    graph: mut<Graph>,
    owner: TypeId,
    type: TypeId,
): void {
    if (ownStruct(program, type) && program.classForm(type) !== null) {
        graph.connect(generics.first(type).position, owner.position);
    }
    for (let i: uint32 = 0; i < parts.count(type, false); i += 1) {
        const inside = parts.part(type, i);
        if (inside !== null && parts.holds(type, i, false)) {
            connect(program, generics, parts, graph, owner, inside);
        }
    }
}

function formOf(program: Program, generics: Generics, parts: Parts, circles: Circles, type: TypeId): uint32 {
    if (is<Variable>(program.types.at(type).shape)) {
        return program.implicit(type) ? armPlain : armAsks;
    }
    if (circles.of(generics.first(type).position) !== null) {
        return armBoxed;
    }
    let result = armPlain;
    for (let i: uint32 = 0; i < parts.count(type, true); i += 1) {
        const inside = parts.part(type, i);
        if (inside === null || !parts.holds(type, i, true)) {
            continue;
        }
        const form = formOf(program, generics, parts, circles, inside);
        if (form === armBoxed) {
            return armBoxed;
        }
        result = form === armAsks ? armAsks : result;
    }
    return result;
}
