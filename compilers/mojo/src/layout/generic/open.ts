// Layout questions about a type with parameters. The tables of the layout are filled for closed types only. A parameter
// answers by its declaration, a class by its own fields and arguments, and every other type by its parts. So the answer is
// one for all applications, and a body never asks from which of them it was read.
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type borrow, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Requirements } from "@program/targets/needs/carry";
import { End, type Need } from "@program/targets/needs/need";
import { effectNever } from "@program/targets/needs/range";
import type { Needs } from "@program/targets/needs/sites";
import type { Selection } from "@program/targets/publication/select";
import type { Facts } from "@program/targets/selection/facts";
import { kindNominal, kindRecord, kindStaticValue, kindUnion, produces } from "@types/domains/domains";
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { ownStruct } from "../class.js";
import type { Releasing } from "../release.js";
import { dispatched } from "../union.js";
import { onlyNumbers } from "./answers.js";
import type { Fields } from "./fields.js";
import type { Choice, Terms } from "./terms.js";

const bitReads: uint32 = 1;
const bitChanges: uint32 = 2;
const bitPlan: uint32 = 4;
const bitThrows: uint32 = 8;
const bitExecutor: uint32 = 16;
const ownLoans: uint32 = 3;

// What the program says about its closed types.
export class Closed {
    readonly reads: Uint32Vector;
    readonly changes: Uint32Vector;
    readonly releasing: borrow<Releasing, releasing>;
    readonly facts: borrow<Facts, selection>;

    constructor(reads: owned<Uint32Vector>, changes: owned<Uint32Vector>, releasing: Releasing, selection: Selection) {
        this.reads = move(reads);
        this.changes = move(changes);
        this.releasing = releasing;
        this.facts = selection.facts;
    }

    bits(type: TypeId): uint32 {
        const reads: uint32 = this.reads.at(type.position) !== 0 ? bitReads : 0;
        const changes: uint32 = this.changes.at(type.position) !== 0 ? bitChanges : 0;
        const plan: uint32 = this.releasing.requiresPlan(type) ? bitPlan : 0;
        const throws: uint32 = this.releasing.throws(type) ? bitThrows : 0;
        const executor: uint32 = this.facts.needsExecutorRelease(type) ? bitExecutor : 0;
        return reads | changes | plan | throws | executor;
    }
}

export class Open {
    // By type: its bits. A class without arguments of its own here, such as the Row of Row<T>, is a type like any other.
    private bits: Uint32Vector;

    constructor(program: Program, fields: Fields, requirements: Requirements, terms: Terms, closed: Closed) {
        const count = program.types.count();
        this.bits = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            if (!program.types.open(type)) {
                const known = closed.bits(type);
                this.bits.replace(i, known);
            } else if (dispatched(program.types.kind(type)) || produces(program.types.kind(type))) {
                // Function values, interface values and tasks own an object of the heap.
                this.bits.replace(i, bitPlan);
            }
        }
        // An alias can choose any of its structs, so it has what one of them has.
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            if (!program.types.open(type) || !terms.has(type)) {
                continue;
            }
            const choices: borrow<List<Choice>> = terms.at(terms.number(type)).choices;
            for (let j: uint32 = 0; j < rowCount(choices); j += 1) {
                const known = this.bits.at(i) | closed.bits(rowAt(choices, j).type);
                this.bits.replace(i, known);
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
                    const next = this.bits.at(i) | this.parts(program, fields, type);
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

    private parts(program: Program, fields: Fields, type: TypeId): uint32 {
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
        for (let i: uint32 = 0; own && i < fields.count(type); i += 1) {
            const field = fields.at(type, i);
            const inside = field.type.position;
            all = all | (field.content.owned() ? this.bits.at(inside) : this.bits.at(inside) & ownLoans);
            all = all | (field.content.read() ? bitReads : field.content.mutable() ? bitChanges : 0);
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
