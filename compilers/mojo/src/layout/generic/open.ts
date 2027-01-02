// Layout questions about a type with parameters. The tables of the layout are filled for closed types only. A parameter
// answers by its declaration, a class by its own fields and arguments, and every other type by its parts. So the answer is
// one for all applications, and a body never asks from which of them it was read.
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Requirements } from "@program/targets/needs/carry";
import { End, type Need } from "@program/targets/needs/need";
import { effectNever } from "@program/targets/needs/range";
import type { Needs } from "@program/targets/needs/sites";
import { kindNominal, kindRecord, kindStaticValue, kindUnion, produces } from "@types/domains/domains";
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { fieldRun, ownStruct } from "../class.js";
import type { Layout } from "../layout.js";
import { dispatched } from "../union.js";
import { onlyNumbers } from "./answers.js";

const bitReads: uint32 = 1;
const bitChanges: uint32 = 2;
const bitPlan: uint32 = 4;
const bitThrows: uint32 = 8;
const bitExecutor: uint32 = 16;
const ownLoans: uint32 = 3;

export class Open {
    // By type: its bits. A class without arguments of its own here, such as the Row of Row<T>, is a type like any other.
    private bits: Uint32Vector;

    constructor(program: Program, layout: Layout, requirements: Requirements) {
        const count = program.types.count();
        this.bits = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            if (!program.types.open(type)) {
                const known = closedBits(layout, type);
                this.bits.replace(i, known);
            } else if (dispatched(program.types.kind(type)) || produces(program.types.kind(type))) {
                // Function values, interface values and tasks own an object of the heap.
                this.bits.replace(i, bitPlan);
            }
        }
        this.parameters(program, requirements);
        // A class can contain itself, so repeat until nothing is new.
        let moved = true;
        while (moved) {
            moved = false;
            for (let i: uint32 = 0; i < count; i += 1) {
                const type = new Id<TypeRow>(i);
                if (program.types.open(type) && !is<Variable>(program.types.at(type).shape)) {
                    const next = this.bits.at(i) | this.parts(program, type);
                    moved = moved || next !== this.bits.at(i);
                    this.bits.replace(i, next);
                }
            }
        }
    }

    // What the declarations say about the ends of their parameters. A parameter that admits only numbers has none.
    private parameters(this: mut<Open>, program: Program, requirements: Requirements): void {
        const needs: borrow<Needs> = requirements.declared();
        const count = program.types.count();
        let plain = zeros(count);
        for (let i: uint32 = 0; i < needs.count(); i += 1) {
            const id = new Id<Need>(i);
            const need: borrow<Need> = needs.at(id);
            const at = need.subject.position;
            const range = requirements.range(id);
            if (onlyNumbers(program, need.subject, range)) {
                plain.replace(at, 1);
            }
            const contract = range.contract;
            if (!is<End>(need.fact) || contract === null || !program.types.open(need.subject)) {
                continue;
            }
            const throws: uint32 = contract.fails === effectNever ? 0 : bitThrows;
            const executor: uint32 = contract.executor === effectNever ? 0 : bitExecutor;
            const known = this.bits.at(at) | throws | executor;
            this.bits.replace(at, known);
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            if (is<Variable>(program.types.at(type).shape) && plain.at(i) === 0 && !program.implicit(type)) {
                const known = this.bits.at(i) | bitPlan;
                this.bits.replace(i, known);
            }
        }
    }

    private parts(program: Program, type: TypeId): uint32 {
        const kind = program.types.kind(type);
        let all: uint32 = 0;
        if (kind.same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
                const member = program.types.member(type, i);
                all = all | this.bits.at(member.position);
            }
            return all;
        }
        const own = ownStruct(program, type);
        if (own) {
            const fields = fieldRun(program, type);
            for (let i: uint32 = 0; i < fields.count; i += 1) {
                const field = program.field(program.at(fields, i));
                const declared = field.declared ?? field.type;
                all = all | (field.content.owned() ? this.bits.at(declared.position) : this.loaned(declared));
                all = all | (field.content.read() ? bitReads : field.content.mutable() ? bitChanges : 0);
            }
        }
        // An Id<T> owns no T, but the origins inside of T stand in its type.
        const held: uint32 = own && kind.same(kindNominal) ? ownLoans : 0xffff_ffff;
        for (let i: uint32 = 0; !kind.same(kindRecord) && i < program.types.argumentCount(type); i += 1) {
            const argument = program.types.argument(type, i);
            if (!program.types.kind(argument).same(kindStaticValue)) {
                all = all | (this.bits.at(argument.position) & held);
            }
        }
        return all;
    }

    private loaned(type: TypeId): uint32 {
        return this.bits.at(type.position) & ownLoans;
    }

    reads(type: TypeId): boolean {
        return (this.bits.at(type.position) & bitReads) !== 0;
    }

    changes(type: TypeId): boolean {
        return (this.bits.at(type.position) & bitChanges) !== 0;
    }

    // Whether Mojo may not end the value by itself.
    requiresPlan(type: TypeId): boolean {
        return (this.bits.at(type.position) & bitPlan) !== 0;
    }

    throws(type: TypeId): boolean {
        return (this.bits.at(type.position) & bitThrows) !== 0;
    }

    // Whether the end of the value can use the executor.
    executor(type: TypeId): boolean {
        return (this.bits.at(type.position) & bitExecutor) !== 0;
    }
}

function closedBits(layout: Layout, type: TypeId): uint32 {
    const reads: uint32 = layout.reads(type) ? bitReads : 0;
    const changes: uint32 = layout.changes(type) ? bitChanges : 0;
    const plan: uint32 = layout.releasing.requiresPlan(type) ? bitPlan : 0;
    const throws: uint32 = layout.releasing.throws(type) ? bitThrows : 0;
    const executor: uint32 = layout.releaseLooped(type) ? bitExecutor : 0;
    return reads | changes | plan | throws | executor;
}
