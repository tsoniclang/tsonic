// One struct for each class, record and union of a declaration, with the parameters of its source and no others.
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { ShapeParameter, type SharedShape } from "@program/targets/families";
import type { InstanceId } from "@core/storage/key";
import { kindNominal, kindUnion } from "@types/domains/domains";
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { genericClass } from "../class.js";
import { absence, shaped } from "../union.js";

const ofClass: uint32 = 0;
const ofShape: uint32 = 1;

// Which parameters own storage in the objects of a struct. An Id<T> owns none, so its values have no end whatever T is.
class Stored {
    private marks: PairIndex;

    constructor(program: Program, source: Definitions) {
        this.marks = new PairIndex();
        // A parameter can reach its storage through the field of another class, so repeat until nothing is new.
        let last: uint32 = 0xffff_ffff;
        while (this.marks.count() !== last) {
            last = this.marks.count();
            for (let i: uint32 = 0; i < program.types.count(); i += 1) {
                const type = new Id<TypeRow>(i);
                if (!program.types.open(type) && genericClass(program, type)) {
                    this.fields(program, source, type);
                }
            }
        }
    }

    has(program: Program, type: TypeId, position: uint32): boolean {
        return this.marks.lookup(program.types.nominalOwner(type).position, position) !== null;
    }

    private fields(this: mut<Stored>, program: Program, source: Definitions, type: TypeId): void {
        const fields = program.fieldsOf(type);
        if (fields === null) {
            return;
        }
        const owner = program.types.nominalOwner(type).position;
        const formals = source.formals(type);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            const declared = field.declared;
            if (!field.content.owned() || declared === null) {
                continue;
            }
            for (let j: uint32 = 0; j < rowCount(formals); j += 1) {
                if (this.owns(program, declared, rowAt(formals, j).type)) {
                    this.marks.insert(owner, j, 1);
                }
            }
        }
    }

    // Whether a value of the type owns a value of this parameter.
    owns(program: Program, type: TypeId, parameter: TypeId): boolean {
        if (!program.types.open(type)) {
            return false;
        }
        if (is<Variable>(program.types.at(type).shape)) {
            return type.same(parameter);
        }
        const kind = program.types.kind(type);
        if (kind.same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
                if (this.owns(program, program.types.member(type, i), parameter)) {
                    return true;
                }
            }
            return false;
        }
        if (!program.types.applied(type)) {
            return false;
        }
        const own = genericClass(program, type);
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            const lent = shaped(program, type) && !program.types.fieldAccess(type, i).owned();
            if (!lent && (!own || this.has(program, type, i))) {
                if (this.owns(program, program.types.argument(type, i), parameter)) {
                    return true;
                }
            }
        }
        return false;
    }
}

export class Generics {
    private readonly program: borrow<Program, program>;
    private readonly source: borrow<Definitions, source>;
    private readonly stored: Stored;
    // By type, open or closed: the type whose struct is written for it.
    private firsts: Uint32Vector;

    constructor(program: Program, source: Definitions) {
        const count = program.types.count();
        this.program = program;
        this.source = source;
        this.stored = new Stored(program, source);
        this.firsts = zeros(count);
        let forms = new PairIndex();
        // A closed application has the layout of its fields, so it comes before an open one.
        for (let pass: uint32 = 0; pass < 2; pass += 1) {
            for (let i: uint32 = 0; i < count; i += 1) {
                const type = new Id<TypeRow>(i);
                if (program.types.open(type) !== (pass === 1)) {
                    continue;
                }
                const first = firstOf(program, source, forms, type);
                this.firsts.replace(i, first);
            }
        }
    }

    first(type: TypeId): TypeId {
        return new Id<TypeRow>(this.firsts.at(type.position));
    }

    // The union or record as it is declared, and the type itself where nothing declares it with parameters.
    pattern(type: TypeId): TypeId {
        const shape = this.shape(type);
        return shape === null ? type : shape.pattern;
    }

    private shape(type: TypeId): origins<SharedShape | null, source> {
        return this.source.union(type) ?? this.source.record(type);
    }

    // Whether the struct has parameters.
    applied(type: TypeId): boolean {
        if (genericClass(this.program, type)) {
            return true;
        }
        const shape = shaped(this.program, type) ? this.shape(type) : null;
        return shape !== null && rowCount(shape.parameters) !== 0;
    }

    // The parameters of the declaration, as its own fields and alternatives name them.
    parameters(type: TypeId): IdList<TypeRow> {
        let result = new IdList<TypeRow>();
        const rows = this.named(type);
        for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
            result.append(rowAt(rows, i).type);
        }
        return move(result);
    }

    // The same with the names of the source.
    named(type: TypeId): List<ShapeParameter> {
        if (genericClass(this.program, type)) {
            return this.rows(type);
        }
        let result = createList<ShapeParameter>();
        const shape = shaped(this.program, type) ? this.shape(type) : null;
        for (let i: uint32 = 0; shape !== null && i < rowCount(shape.parameters); i += 1) {
            appendRow(result, rowAt(shape.parameters, i));
        }
        return move(result);
    }

    // The parameters that a function declares itself.
    formals(id: InstanceId): List<ShapeParameter> {
        return this.rows(id);
    }

    private rows(subject: TypeId | InstanceId): List<ShapeParameter> {
        let result = createList<ShapeParameter>();
        const formals = this.source.formals(subject);
        for (let i: uint32 = 0; i < rowCount(formals); i += 1) {
            const formal = rowAt(formals, i);
            const name: string = formal.name;
            appendRow(result, new ShapeParameter(formal.type, name));
        }
        return move(result);
    }

    // What a use of the struct gives for a parameter.
    argument(type: TypeId, position: uint32): TypeId {
        if (genericClass(this.program, type)) {
            return this.program.types.argument(type, position);
        }
        const shape = this.shape(type);
        const actual = shape === null ? null : shape.argument(type, position);
        if (actual === null) {
            throw new Error("An application without an argument for a parameter of its declaration");
        }
        return actual;
    }

    // The same alternative in another application of one declared union.
    image(to: TypeId, from: TypeId, member: TypeId): TypeId | null {
        if (to.same(from)) {
            return member;
        }
        const shape = this.source.union(from);
        const key = shape === null ? null : this.source.arm(shape.pattern, from, member);
        return shape === null || key === null ? null : this.source.arm(to, shape.pattern, key);
    }

    // The alternative of the declaration behind one of an application: T for the string of Result<string>.
    arm(union: TypeId, member: TypeId): TypeId {
        const arm = this.image(this.pattern(union), union, member);
        if (arm === null) {
            throw new Error("A union whose declaration does not decide its alternative");
        }
        return arm;
    }

    tag(union: TypeId, member: TypeId): uint32 {
        return absence(this.program, member) ? 0 : this.arm(union, member).position + 1;
    }

    // Whether the objects own a value of this parameter.
    holds(type: TypeId, position: uint32): boolean {
        if (genericClass(this.program, type)) {
            return this.stored.has(this.program, type, position);
        }
        const shape = this.shape(type);
        if (shape === null || position >= rowCount(shape.parameters)) {
            return false;
        }
        return this.stored.owns(this.program, shape.pattern, rowAt(shape.parameters, position).type);
    }
}

// All applications of one class have its declaration, and those of a union or a record the pattern of their family.
function firstOf(program: Program, source: Definitions, forms: mut<PairIndex>, type: TypeId): uint32 {
    if (program.types.kind(type).same(kindNominal)) {
        // Those of a native class share its name.
        return program.types.applied(type)
            ? (forms.insert(program.types.nominalOwner(type).position, ofClass, type.position) ?? type.position)
            : type.position;
    }
    const shape = shaped(program, type) ? (source.union(type) ?? source.record(type)) : null;
    return shape === null
        ? type.position
        : (forms.insert(shape.pattern.position, ofShape, type.position) ?? type.position);
}
