// How the struct of a declaration says what its end does. The declared fields and the hook decide it, so one struct serves
// all its applications, and a closed application asks the same table as an open one.
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindRecord, kindUnion, produces } from "@types/domains/domains";
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { genericClass, ownStruct } from "../class.js";
import type { Releasing } from "../release.js";
import { dispatched } from "../union.js";
import type { Generics } from "./classes.js";
import type { Fields } from "./fields.js";
import type { Open } from "./open.js";

const bitAlways: uint32 = 1;
const bitExecutor: uint32 = 2;
const bitDeep: uint32 = 4;
const bitGroup: uint32 = 8;

export class StructEnds {
    private readonly generics: borrow<Generics, generics>;
    // By the first type of a struct.
    private bits: Uint32Vector;
    // By the first type and the position of a parameter: its argument decides whether Mojo can end the values by itself.
    private given: PairIndex;

    constructor(program: Program, generics: Generics, fields: Fields, open: Open, releasing: Releasing) {
        const count = program.types.count();
        this.generics = generics;
        this.bits = zeros(count);
        this.given = new PairIndex();
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            const first = generics.first(type);
            if (!program.types.open(type) && releasing.deep(type)) {
                const group: uint32 = releasing.group(type) === null ? 0 : bitGroup;
                this.add(first, bitDeep | group);
            }
            const hook = open.hook(generics, type);
            if (hook.runs) {
                this.add(first, bitAlways | (hook.executor ? bitExecutor : 0));
            }
        }
        // A class can have a field of another class, so repeat until nothing is new.
        let last: uint32 = 0xffff_ffff;
        while (this.marks() !== last) {
            last = this.marks();
            for (let i: uint32 = 0; i < count; i += 1) {
                const type = new Id<TypeRow>(i);
                if (generics.first(type).same(type)) {
                    this.enter(program, fields, open, type);
                }
            }
        }
    }

    private marks(): uint32 {
        let result = this.given.count();
        for (let i: uint32 = 0; i < this.bits.count(); i += 1) {
            result += this.bits.at(i);
        }
        return result;
    }

    private add(this: mut<StructEnds>, first: TypeId, bits: uint32): void {
        const known = this.bits.at(first.position) | bits;
        this.bits.replace(first.position, known);
    }

    private enter(this: mut<StructEnds>, program: Program, fields: Fields, open: Open, type: TypeId): void {
        const kind = program.types.kind(type);
        if (kind.same(kindUnion)) {
            const pattern = this.generics.pattern(type);
            for (let i: uint32 = 0; i < program.types.memberCount(pattern); i += 1) {
                this.part(program, open, type, program.types.member(pattern, i));
            }
            return;
        }
        if (dispatched(kind) || produces(kind)) {
            this.part(program, open, type, type);
            return;
        }
        if (!ownStruct(program, type)) {
            return;
        }
        for (let i: uint32 = 0; i < fields.count(type); i += 1) {
            if (fields.at(type, i).content.owned()) {
                this.part(program, open, type, fields.declared(type, i));
            }
        }
    }

    // What a part of the struct says about the end of the whole.
    private part(this: mut<StructEnds>, program: Program, open: Open, owner: TypeId, type: TypeId): void {
        if (open.executor(type)) {
            this.add(owner, bitExecutor);
        }
        if (open.requiresPlan(type) && this.decides(program, owner, type)) {
            this.add(owner, bitAlways);
        }
    }

    // Whether the part never lets Mojo end it. Otherwise the parameters in it that decide are noted.
    private decides(this: mut<StructEnds>, program: Program, owner: TypeId, type: TypeId): boolean {
        if (!program.types.open(type)) {
            return true;
        }
        if (is<Variable>(program.types.at(type).shape)) {
            const position = this.position(owner, type);
            if (position === null) {
                return true;
            }
            this.given.insert(owner.position, position, 1);
            return false;
        }
        const kind = program.types.kind(type);
        if (kind.same(kindUnion)) {
            let always = false;
            for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
                always = this.decides(program, owner, program.types.member(type, i)) || always;
            }
            return always;
        }
        if (dispatched(kind) || produces(kind) || !program.types.applied(type)) {
            return true;
        }
        const own = genericClass(program, type);
        if (own && this.always(type)) {
            return true;
        }
        let always = false;
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            const lent = kind.same(kindRecord) && !program.types.fieldAccess(type, i).owned();
            const counts = own
                ? this.depends(type, i)
                : !lent && program.types.staticDomain(program.types.argument(type, i)) === null;
            if (counts && program.types.open(program.types.argument(type, i))) {
                always = this.decides(program, owner, program.types.argument(type, i)) || always;
            }
        }
        return always;
    }

    private position(owner: TypeId, parameter: TypeId): uint32 | null {
        const parameters = this.generics.parameters(owner);
        for (let i: uint32 = 0; i < parameters.count(); i += 1) {
            if (parameters.at(i).same(parameter)) {
                return i;
            }
        }
        return null;
    }

    private has(type: TypeId, bit: uint32): boolean {
        return (this.bits.at(this.generics.first(type).position) & bit) !== 0;
    }

    // Whether Mojo can end none of the values by itself.
    always(type: TypeId): boolean {
        return this.has(type, bitAlways);
    }

    // Whether the argument of this parameter decides it.
    depends(type: TypeId, position: uint32): boolean {
        return this.given.lookup(this.generics.first(type).position, position) !== null;
    }

    // Whether the end of the struct has the input for the executor.
    looped(type: TypeId): boolean {
        return this.has(type, bitExecutor);
    }

    // Whether a value can contain values of any depth, and whether every value of the struct can.
    deep(type: TypeId): boolean {
        return this.has(type, bitDeep);
    }

    alwaysDeep(program: Program, type: TypeId): boolean {
        return this.has(type, bitGroup) || (this.deep(type) && !this.generics.applied(type));
    }
}
