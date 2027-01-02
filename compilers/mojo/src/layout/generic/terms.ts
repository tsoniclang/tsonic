// Types with parameters whose struct belongs to one closed type: a function type, an interface value, a sequence and a union
// without a declaration. Each is an alias that chooses the struct of the closed type.
//     comptime ItemToResult[T: Movable, U: Movable] = Int32ToString if T == Int32 and U == String else …
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { TextIndex } from "@base/text/text-index";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { argumentsOf } from "@program/rows/patterns";
import type { Requirements } from "@program/targets/needs/carry";
import { type Need, Shape } from "@program/targets/needs/need";
import type { Needs } from "@program/targets/needs/sites";
import { kindCallable, kindNominal, kindRecord, kindSequence, kindUnion, labelOf } from "@types/domains/domains";
import type { Types } from "@types/formation/formation";
import { type PassingMode, type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { concat, decimal } from "../../platform/format.js";
import { dispatched, tagged } from "../union.js";
import type { Generics } from "./classes.js";

// What one closed type gives for the parameters, in their order.
export class Choice {
    readonly type: TypeId;
    readonly actuals: IdList<TypeRow>;

    constructor(type: TypeId, actuals: IdList<TypeRow>) {
        this.type = type;
        this.actuals = actuals;
    }
}

export class Term {
    // The first type with parameters that has this form, and its parameters in the order of their first use.
    readonly type: TypeId;
    readonly parameters: IdList<TypeRow>;
    choices: List<Choice>;

    constructor(type: TypeId, parameters: IdList<TypeRow>) {
        this.type = type;
        this.parameters = parameters;
        this.choices = createList<Choice>();
    }
}

// The form of a type without the names of its parameters: (T, T) => U and (A, A) => B are one.
class Reading {
    private readonly program: borrow<Program, program>;
    parameters: IdList<TypeRow>;
    text: string;

    constructor(program: Program) {
        this.program = program;
        this.parameters = new IdList<TypeRow>();
        this.text = "";
    }

    private word(this: mut<Reading>, word: string, number: uint32): void {
        this.text = concat(concat(this.text, word), concat(decimal(number), " "));
    }

    private parameter(this: mut<Reading>, type: TypeId): void {
        for (let i: uint32 = 0; i < this.parameters.count(); i += 1) {
            if (this.parameters.at(i).same(type)) {
                this.word("$", i);
                return;
            }
        }
        this.word("$", this.parameters.count());
        this.parameters.append(type);
    }

    private passed(this: mut<Reading>, mode: PassingMode, type: TypeId): void {
        this.word("m", mode.owned() ? 0 : mode.mutable() ? 2 : 1);
        this.read(type);
    }

    read(this: mut<Reading>, type: TypeId): void {
        const types: borrow<Types> = this.program.types;
        if (!types.open(type)) {
            this.word("t", type.position);
            return;
        }
        if (is<Variable>(types.at(type).shape)) {
            this.parameter(type);
            return;
        }
        const kind = types.kind(type);
        this.word(labelOf(kind), 0);
        if (kind.same(kindCallable)) {
            for (let i: uint32 = 0; i < types.parameterCount(type); i += 1) {
                this.passed(types.parameterAccess(type, i), types.parameterType(type, i));
            }
            this.passed(types.resultBinding(type).access, types.resultType(type));
        } else if (kind.same(kindUnion)) {
            for (let i: uint32 = 0; i < types.memberCount(type); i += 1) {
                this.read(types.member(type, i));
            }
        } else {
            if (kind.same(kindNominal) || dispatched(kind)) {
                this.word("d", types.nominalOwner(type).position);
            } else if (kind.same(kindRecord)) {
                this.word("r", types.recordNames(type).set);
            }
            for (let i: uint32 = 0; i < types.argumentCount(type); i += 1) {
                this.read(types.argument(type, i));
            }
        }
        this.word("e", 0);
    }
}

export class Terms {
    private readonly program: borrow<Program, program>;
    private readonly generics: borrow<Generics, generics>;
    private names: TextIndex;
    private rows: List<Term>;
    // By type with parameters: one more than its term.
    private known: PairIndex;
    private chosen: PairIndex;

    constructor(program: Program, generics: Generics, requirements: Requirements) {
        this.program = program;
        this.generics = generics;
        this.names = new TextIndex(0xffff_fff0);
        this.rows = createList<Term>();
        this.known = new PairIndex();
        this.chosen = new PairIndex();
        const needs: borrow<Needs> = requirements.declared();
        for (let i: uint32 = 0; i < needs.count(); i += 1) {
            const id = new Id<Need>(i);
            const need: borrow<Need> = needs.at(id);
            if (!is<Shape>(need.fact) || !this.chooses(need.subject)) {
                continue;
            }
            const number = this.enter(need.subject);
            const range = requirements.range(id);
            for (let j: uint32 = 0; j < range.types.count(); j += 1) {
                this.choose(number, need.subject, range.types.at(j));
            }
        }
    }

    // Whether the type has parameters and no struct that takes them.
    chooses(type: TypeId): boolean {
        if (!this.program.types.open(type)) {
            return false;
        }
        const kind = this.program.types.kind(type);
        if (dispatched(kind) || kind.same(kindSequence)) {
            return true;
        }
        return tagged(this.program, type) && !this.generics.applied(type);
    }

    private enter(this: mut<Terms>, type: TypeId): uint32 {
        const before = this.known.lookup(type.position, 0);
        if (before !== null) {
            return before;
        }
        let reading = new Reading(this.program);
        reading.read(type);
        const number = this.names.intern(reading.text);
        if (number === null) {
            throw new Error("Too many types with parameters");
        }
        if (number === rowCount(this.rows)) {
            const parameters = move(reading.parameters);
            const row = new Term(type, parameters);
            appendRow(this.rows, move(row));
        }
        this.known.insert(type.position, 0, number);
        return number;
    }

    private choose(this: mut<Terms>, number: uint32, pattern: TypeId, type: TypeId): void {
        if (this.program.types.open(type) || this.chosen.insert(number, type.position, 1) !== null) {
            return;
        }
        let matches = new PairIndex();
        if (!argumentsOf(this.program.types, pattern, type, matches)) {
            throw new Error("A closed type that does not show what it gives for its parameters");
        }
        const parameters = this.parametersOf(pattern);
        let actuals = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < parameters.count(); i += 1) {
            const actual = matches.lookup(parameters.at(i).position, 0);
            if (actual === null) {
                throw new Error("A parameter without a type in an application");
            }
            actuals.append(new Id<TypeRow>(actual));
        }
        const choice = new Choice(type, move(actuals));
        const row = editRow(this.rows, number);
        appendRow(row.choices, move(choice));
    }

    private parametersOf(type: TypeId): IdList<TypeRow> {
        let reading = new Reading(this.program);
        reading.read(type);
        return move(reading.parameters);
    }

    count(): uint32 {
        return rowCount(this.rows);
    }

    at(number: uint32): borrow<Term, this> {
        return rowAt(this.rows, number);
    }

    number(type: TypeId): uint32 {
        const number = this.known.lookup(type.position, 0);
        if (number === null) {
            throw new Error("A type with parameters that no body or head names");
        }
        return number;
    }

    has(type: TypeId): boolean {
        return this.known.lookup(type.position, 0) !== null;
    }

    // The parameters of this use, in the order of the alias.
    actuals(type: TypeId): IdList<TypeRow> {
        return this.parametersOf(type);
    }
}
