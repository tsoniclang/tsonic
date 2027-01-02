import { loanForm, loanPointer } from "./loan.js";
import type { Definitions } from "@program/targets/definitions";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Cleanup, type Field } from "@core/storage/layout";
import { is, move, type mut, type uint32 } from "@platform/core";
import { rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Subject } from "@program/targets/parameters/subject";
import {
    type Kind,
    kindArray,
    kindBlock,
    kindList,
    kindNominal,
    kindRecord,
    kindStaticValue,
    kindTypeConstructor,
    kindUnion,
    kindUnsafeCell,
} from "@types/domains/domains";
import { ClassType, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { fieldRun, genericClass } from "./class.js";
import type { Layout } from "./layout.js";
import { onlyArm, tagged } from "./union.js";

// Keep the binder of the selected open union. If its formal arguments cannot
// all be recovered, only complete arms can be parameters for this family.
export function payloadBinders(program: Program, source: Definitions): Uint32Vector {
    let arms = zeros(program.types.count());
    for (let i: uint32 = 0; i < arms.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const first = source.groups.layout(type).position;
        if (arms.at(first) !== 0 || !tagged(program, type)) {
            continue;
        }
        const family = source.union(type);
        if (family === null) {
            continue;
        }
        if (rowCount(family.parameters) === 0) {
            arms.replace(first, 1);
        }
        for (let j: uint32 = 0; j < rowCount(family.parameters); j += 1) {
            if (family.argument(type, j) === null) {
                arms.replace(first, 1);
                break;
            }
        }
    }
    return move(arms);
}

// The forms that take the types inside them as parameters in Mojo as well.
export function open(kind: Kind): boolean {
    return (
        kind.same(kindList) ||
        kind.same(kindNominal) ||
        kind.same(kindRecord) ||
        kind.same(kindBlock) ||
        kind.same(kindUnsafeCell) ||
        kind.same(kindArray)
    );
}

// Which parameters own storage in the objects of a class. Id<T> has none, so its values have no end whatever T is.
class Stored {
    private marks: PairIndex;

    constructor(program: Program) {
        this.marks = new PairIndex();
        // A parameter can reach its storage through the field of another class, so repeat until nothing is new.
        let last: uint32 = 0xffff_ffff;
        while (this.marks.count() !== last) {
            last = this.marks.count();
            for (let i: uint32 = 0; i < program.types.count(); i += 1) {
                const type = new Id<TypeRow>(i);
                if (!program.types.open(type) && genericClass(program, type)) {
                    this.fields(program, type);
                }
            }
        }
    }

    has(program: Program, owner: TypeId, position: uint32): boolean {
        return this.marks.lookup(program.types.nominalOwner(owner).position, position) !== null;
    }

    private fields(this: mut<Stored>, program: Program, type: TypeId): void {
        const fields = fieldRun(program, type);
        const owner = program.types.nominalOwner(type).position;
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            if (field.content.owned() && field.declared !== null) {
                this.owned(program, owner, field.declared);
            }
        }
    }

    private owned(this: mut<Stored>, program: Program, owner: uint32, type: TypeId): void {
        if (!program.types.open(type)) {
            return;
        }
        const shape = program.types.at(type).shape;
        if (is<Variable>(shape)) {
            this.marks.insert(owner, shape.position, 1);
            return;
        }
        const kind = program.types.kind(type);
        if (kind.same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
                const inner = program.types.member(type, i);
                this.owned(program, owner, inner);
            }
            return;
        }
        if (!open(kind)) {
            return;
        }
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            const inner = program.types.argument(type, i);
            if (!kind.same(kindNominal) || this.has(program, type, i)) {
                this.owned(program, owner, inner);
            }
        }
    }
}

// One struct stands for all applications of a class. Its parameters are those of the class, and one more for each field whose
// type cannot be written with them, such as `T | null` where T can contain null.
export class Generics {
    private readonly stored: Stored;
    // By declaration: 1 if an arm of this class stands in the optional itself, 2 if it has a block of its own.
    private arms: Uint32Vector;
    // By declaration and field: the number of the extra parameter. By declaration and number: the field.
    private extras: PairIndex;
    private fields: PairIndex;
    private extraCounts: Uint32Vector;
    // By record type: one if it has a struct without parameters.
    private plain: Uint32Vector;
    // By declaration: one if its objects have an end whatever its arguments are.
    private ends: Uint32Vector;
    private copies: Uint32Vector;
    private reading: Uint32Vector;
    private changing: Uint32Vector;

    constructor(program: Program, layout: Layout) {
        const count = program.types.count();
        this.stored = new Stored(program);
        this.extras = new PairIndex();
        this.fields = new PairIndex();
        this.extraCounts = zeros(count);
        this.plain = zeros(count);
        this.ends = zeros(count);
        this.copies = zeros(count);
        this.reading = zeros(count);
        this.changing = zeros(count);
        this.arms = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            const arm = program.types.open(type) ? null : onlyArm(program, type);
            if (arm !== null && genericClass(program, arm)) {
                const owner = program.types.nominalOwner(arm).position;
                const form: uint32 = layout.boxes.has(arm) ? 2 : 1;
                const seen = this.arms.at(owner) | form;
                this.arms.replace(owner, seen);
            }
        }
        let moved = true;
        while (moved) {
            moved = false;
            for (let i: uint32 = 0; i < count; i += 1) {
                const type = new Id<TypeRow>(i);
                if (!program.types.open(type) && genericClass(program, type)) {
                    moved = this.visit(program, layout, type) || moved;
                }
            }
        }
    }

    private visit(this: mut<Generics>, program: Program, layout: Layout, type: TypeId): boolean {
        const owner = program.types.nominalOwner(type).position;
        let moved = false;
        if (layout.copyable(program, type) && this.copies.at(owner) === 0) {
            this.copies.replace(owner, 1);
            moved = true;
        }
        const cleanup = program.cleanup(type);
        let own = is<Cleanup>(cleanup) && cleanup.hook !== null;
        let reads = false;
        let changes = false;
        const fields = fieldRun(program, type);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            const declared = field.declared;
            const open = declared !== null && program.types.open(declared);
            let extra = this.extras.lookup(owner, i) !== null;
            if (!extra && open && !this.fits(program, layout, field)) {
                const next = this.extraCounts.at(owner);
                this.extras.insert(owner, i, next);
                this.fields.insert(owner, next, i);
                this.extraCounts.replace(owner, next + 1);
                extra = true;
                moved = true;
            }
            if (extra) {
                continue;
            }
            reads = reads || field.content.read();
            changes = changes || field.content.mutable();
            const nested = open && genericClass(program, field.type);
            const inner: uint32 = nested ? program.types.nominalOwner(field.type).position : 0;
            if (!open) {
                own = own || (field.content.owned() && layout.releasing.requiresPlan(field.type));
                reads = reads || layout.reads(field.type);
                changes = changes || layout.changes(field.type);
            } else if (nested) {
                own = own || (field.content.owned() && this.ends.at(inner) !== 0);
                reads = reads || this.reading.at(inner) !== 0;
                changes = changes || this.changing.at(inner) !== 0;
            }
        }
        moved = mark(this.ends, owner, own) || moved;
        moved = mark(this.reading, owner, reads) || moved;
        return mark(this.changing, owner, changes) || moved;
    }

    // A read of a bare parameter may be a number or a span. A mutable loan uses the field's
    // own pointer origin whenever all applications have the pointer convention.
    private fits(program: Program, layout: Layout, field: Field): boolean {
        const declared = field.declared;
        if (declared === null || !this.written(program, layout, declared, field.type)) {
            return false;
        }
        if (field.content.owned()) {
            return true;
        }
        if (field.content.mutable() && is<Variable>(program.types.at(declared).shape)) {
            return loanForm(program, field.type, true).same(loanPointer);
        }
        const arm = onlyArm(program, declared) ?? declared;
        return open(program.types.kind(arm)) && !is<Variable>(program.types.at(arm).shape);
    }

    // The record or union gets a struct without parameters, which a body with parameters cannot name.
    close(this: mut<Generics>, type: TypeId): boolean {
        const old = this.plain.at(type.position);
        this.plain.replace(type.position, 1);
        return old === 0;
    }

    // Whether the type with the parameters of the declaration names the same native type for every application.
    written(program: Program, layout: Layout, declared: TypeId | null, type: TypeId): boolean {
        if (declared === null || !program.types.at(declared).open) {
            return true;
        }
        const kind = program.types.kind(declared);
        const shape = program.types.at(declared).shape;
        if (is<Variable>(shape)) {
            return !shape.asked;
        }
        const arm = onlyArm(program, declared);
        if (arm !== null) {
            const actual = onlyArm(program, type);
            if (actual === null || (layout.boxes.has(actual) && !this.boxed(program, actual))) {
                return false;
            }
            return this.written(program, layout, arm, actual);
        }
        if (tagged(program, declared) && tagged(program, type)) {
            const family = layout.source.union(type);
            if (family === null || this.plain.at(type.position) !== 0) {
                return false;
            }
            for (let i: uint32 = 0; i < rowCount(family.parameters); i += 1) {
                const formal = family.argument(declared, i);
                const argument = family.argument(type, i);
                if (formal === null || argument === null || !this.written(program, layout, formal, argument)) {
                    return false;
                }
            }
            return true;
        }
        if (!kind.same(program.types.kind(type)) || !open(kind)) {
            return false;
        }
        if (kind.same(kindNominal)) {
            const actual = program.types.at(type).shape;
            if (!is<ClassType>(shape) || !is<ClassType>(actual) || !shape.declaration.same(actual.declaration)) {
                return false;
            }
            if (this.extraCounts.at(program.types.nominalOwner(type).position) !== 0) {
                return false;
            }
        }
        const count = program.types.argumentCount(declared);
        if (count !== program.types.argumentCount(type) || this.plain.at(type.position) !== 0) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const left = program.types.argument(declared, i);
            const right = program.types.argument(type, i);
            if (!this.written(program, layout, left, right)) {
                return false;
            }
        }
        return true;
    }

    // Whether the arms of this class have a block of their own for every application.
    private boxed(program: Program, arm: TypeId): boolean {
        return genericClass(program, arm) && this.arms.at(program.types.nominalOwner(arm).position) === 2;
    }

    // The place of an argument among the native ones. Null for a type function, which Mojo cannot take.
    index(program: Program, type: TypeId, position: uint32): uint32 | null {
        if (program.types.kind(program.types.argument(type, position)).same(kindTypeConstructor)) {
            return null;
        }
        let index: uint32 = 0;
        for (let i: uint32 = 0; i < position; i += 1) {
            if (!program.types.kind(program.types.argument(type, i)).same(kindTypeConstructor)) {
                index += 1;
            }
        }
        return index;
    }

    count(program: Program, type: TypeId): uint32 {
        let count: uint32 = 0;
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            if (!program.types.kind(program.types.argument(type, i)).same(kindTypeConstructor)) {
                count += 1;
            }
        }
        return count;
    }

    extraCount(program: Program, type: TypeId): uint32 {
        return this.extraCounts.at(program.types.nominalOwner(type).position);
    }

    // The field whose type is this extra parameter.
    extraField(program: Program, type: TypeId, number: uint32): uint32 {
        return this.fields.lookup(program.types.nominalOwner(type).position, number) ?? 0;
    }

    extra(program: Program, type: TypeId, field: uint32): uint32 | null {
        return this.extras.lookup(program.types.nominalOwner(type).position, field);
    }

    // Whether the class itself has an end: a hook, or a field with one that no argument decides.
    ending(program: Program, type: TypeId): boolean {
        return this.ends.at(program.types.nominalOwner(type).position) !== 0;
    }

    reads(program: Program, type: TypeId): boolean {
        return this.reading.at(program.types.nominalOwner(type).position) !== 0;
    }

    changes(program: Program, type: TypeId): boolean {
        return this.changing.at(program.types.nominalOwner(type).position) !== 0;
    }

    copyable(program: Program, type: TypeId): boolean {
        return this.copies.at(program.types.nominalOwner(type).position) !== 0;
    }

    // Whether the objects of the class own a value of this parameter.
    holds(program: Program, type: TypeId, position: uint32): boolean {
        return (
            !program.types.kind(program.types.argument(type, position)).same(kindStaticValue) &&
            this.stored.has(program, type, position)
        );
    }

    // Whether a value of the type owns what its argument at this place names.
    stores(program: Program, type: TypeId, position: uint32): boolean {
        const kind = program.types.kind(type);
        if (kind.same(kindRecord)) {
            // { key: borrow<K> } shows a K and owns none.
            return program.types.fieldAccess(type, position).owned();
        }
        return !kind.same(kindNominal) || this.stored.has(program, type, position);
    }

    // Whether a value of the type owns a value of this one parameter of a body.
    ownsPosition(program: Program, subject: Subject, type: TypeId, position: uint32): boolean {
        if (!program.types.open(type)) {
            return false;
        }
        if (is<Variable>(program.types.at(type).shape)) {
            const place = subject.position(program, type);
            return place !== null && place === position;
        }
        const kind = program.types.kind(type);
        const union = kind.same(kindUnion);
        if (!union && !open(kind)) {
            return false;
        }
        const count = union ? program.types.memberCount(type) : program.types.argumentCount(type);
        for (let i: uint32 = 0; i < count; i += 1) {
            const inside = union ? program.types.member(type, i) : program.types.argument(type, i);
            if ((union || this.stores(program, type, i)) && this.ownsPosition(program, subject, inside, position)) {
                return true;
            }
        }
        return false;
    }

    // Whether a value of the type owns a value whose type is a parameter.
    owns(program: Program, type: TypeId): boolean {
        return this.ownsVariable(program, type, null);
    }

    // The same for this one parameter.
    ownsVariable(program: Program, type: TypeId, variable: TypeId | null): boolean {
        if (!program.types.open(type)) {
            return false;
        }
        if (is<Variable>(program.types.at(type).shape)) {
            return variable === null || type.same(variable);
        }
        const kind = program.types.kind(type);
        if (kind.same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
                if (this.ownsVariable(program, program.types.member(type, i), variable)) {
                    return true;
                }
            }
            return false;
        }
        if (!open(kind)) {
            return false;
        }
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            if (
                this.stores(program, type, i) &&
                this.ownsVariable(program, program.types.argument(type, i), variable)
            ) {
                return true;
            }
        }
        return false;
    }
}

function mark(rows: mut<Uint32Vector>, position: uint32, set: boolean): boolean {
    if (!set || rows.at(position) !== 0) {
        return false;
    }
    rows.replace(position, 1);
    return true;
}
