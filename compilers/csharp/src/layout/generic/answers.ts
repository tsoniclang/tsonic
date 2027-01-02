// How C# expresses each need of a generic definition. The table is in design/hld/01d-generic-answers.md. An answer comes
// from the need and its range alone: no application, no name and no library enters. A type answers for itself, so a caller
// passes only the two things that C# cannot write: a number, and a field whose type depends on one or on a type function.
import type { Id } from "@base/identity/id";
import { type ExternalKey, RequirementKey } from "@core/storage/key";
import { WrappingOperator } from "@names/declarations/core";
import { createList } from "@platform/list";
import type { Program } from "@program/rows/program";
import { type Target } from "@program/targets/control/bodies";
import { type Language, type Part, Supply } from "@program/targets/needs/answers";
import {
    type Answer,
    Call,
    type Choice,
    Constant,
    Fact,
    Native,
    type Need,
    type NeedId,
    Operate,
    Parameter,
    type Rule,
    Rules,
    Shape,
} from "@program/targets/needs/need";
import type { Range } from "@program/targets/needs/range";
import type { Needs } from "@program/targets/needs/sites";
import { NumericOperator } from "@syntax/tokens/operators";
import { scalarCount, scalarKind } from "@types/builtins/open-numbers";
import {
    floating,
    type Kind,
    kindApplication,
    kindChar,
    kindNominal,
    kindUnion,
    kindVariable,
    numeric,
} from "@types/domains/domains";
import { Relation } from "@types/domains/operators";
import type { Types } from "@types/formation/formation";
import { type TypeId, Variable } from "@types/rows/type-rows";
import { openStruct, scalarName } from "../class.js";
import type { Operations } from "./operation.js";
import { formInput, suppliesOf, unwritable } from "./supplies.js";

export class CSharpLanguage implements Language {
    private readonly program: borrow<Program, program>;
    private readonly natives: borrow<Operations, natives>;
    private readonly table: Rules;
    private readonly operation: Id<Rule>;
    private readonly constant: Id<Rule>;
    private readonly field: Id<Rule>;

    constructor(program: Program, natives: Operations) {
        this.program = program;
        this.natives = natives;
        let table = new Rules();
        this.operation = table.add("An operation of .NET for one type");
        this.constant = table.add("A value known at compile time");
        this.field = table.add("A field whose type C# cannot write");
        this.table = move(table);
    }

    rules(): borrow<Rules, this> {
        return this.table;
    }

    answer(need: Need, range: Range): Answer {
        const fact: borrow<Fact> = need.fact;
        if (is<Call>(fact)) {
            const target: borrow<Target> = fact.target;
            return this.by(!is<Id<ExternalKey>>(target) || this.natives.first(target) !== null, this.operation);
        }
        if (is<Constant>(fact)) {
            // A number of type T is T.CreateTruncating(1), and the type knows its own number.
            return this.by(fact.identity || every(this.program, need.subject, range, number), this.constant);
        }
        if (is<Shape>(fact)) {
            return this.by(!unwritable(this.program, need.subject), this.field);
        }
        return new Native();
    }

    supply(id: NeedId, need: Need, subject: TypeId, grows: boolean): Supply {
        return grows ? new Supply(formInput, createList<Part>()) : suppliesOf(this.program, id, need, subject);
    }

    // A class has the number and the type of its field in its own type, so its methods need none of their own.
    onClass(need: Need): boolean {
        return true;
    }

    private by(native: boolean, rule: Id<Rule>): Answer {
        return native ? new Native() : new Parameter(rule);
    }
}

// Whether the tag of the union answers: the test names some of its alternatives, and no two of them can be one type.
export function readsTag(program: Program, needs: Needs, subject: TypeId, choice: Choice): boolean {
    const types: borrow<Types> = program.types;
    if (choice.disposal || !types.kind(subject).same(kindUnion) || !distinctArms(types, subject)) {
        return false;
    }
    const question = needs.test(choice.test);
    if (question.predicate !== null || question.alternatives.count() === 0) {
        return false;
    }
    for (let i: uint32 = 0; i < question.alternatives.count(); i += 1) {
        if (!armOf(types, subject, question.alternatives.at(i))) {
            return false;
        }
    }
    return true;
}

function armOf(types: Types, union: TypeId, arm: TypeId): boolean {
    for (let i: uint32 = 0; i < types.memberCount(union); i += 1) {
        if (types.member(union, i).same(arm)) {
            return true;
        }
    }
    return false;
}

// One<T> | Two<T> | Bad: yes. T | Bad and One<T> | One<uint8[]>: no, since an argument can make one type of two.
function distinctArms(types: Types, union: TypeId): boolean {
    for (let i: uint32 = 0; i < types.memberCount(union); i += 1) {
        const left = types.member(union, i);
        const kind = types.kind(left);
        if (kind.same(kindVariable) || kind.same(kindApplication)) {
            return false;
        }
        for (let j: uint32 = 0; j < i; j += 1) {
            const right = types.member(union, j);
            const nominal = kind.same(kindNominal) && types.kind(right).same(kindNominal);
            const closed = !types.open(left) && !types.open(right);
            const same = nominal
                ? types.nominalOwner(left).same(types.nominalOwner(right))
                : kind.same(types.kind(right));
            if (same && !closed) {
                return false;
            }
        }
    }
    return true;
}

// Whether a bound reaches the member without a function between: the subject is a parameter, and every type that its
// declaration admits is a struct of the program with the member.
//     where R : struct, KeepsItems<R>      default(R).Keeps(in rule, n)
export function bounded(program: Program, need: Need, range: Range): boolean {
    const fact: borrow<Fact> = need.fact;
    if (!is<Call>(fact) || !is<RequirementKey>(fact.open) || !is<Variable>(program.types.at(need.subject).shape)) {
        return false;
    }
    if (range.every || !range.memberProved || range.types.count() === 0) {
        return false;
    }
    for (let i: uint32 = 0; i < range.types.count(); i += 1) {
        if (!openStruct(program, range.types.at(i))) {
            return false;
        }
    }
    return true;
}

// .NET has the operators of numbers as interfaces. `string` and `bool` have none of them.
export function operates(program: Program, subject: TypeId, fact: Operate, range: Range): boolean {
    const form = fact.operation;
    const numbers = every(program, subject, range, number);
    if (is<Relation | NumericOperator | WrappingOperator>(form)) {
        return numbers;
    }
    // CreateTruncating turns 300.7 into the byte 255, where the closed conversion of C# gives 0.
    const second = fact.second;
    if (!numbers || second === null) {
        return false;
    }
    const kind = program.types.kind(second);
    return fact.destinationFirst
        ? integral(kind) || every(program, subject, range, float)
        : every(program, subject, range, integral) || float(kind);
}

// Numbers, `boolean` and `char`. They have no end, and their copy is the plain copy of C#.
export function scalars(program: Program, subject: TypeId, range: Range): boolean {
    return every(program, subject, range, scalar);
}

// A parameter that stands for one of several scalars, `T extends int32 | int64`, has no bound. Shared lists them apart.
function every(program: Program, subject: TypeId, range: Range, test: (kind: Kind) => boolean): boolean {
    const choices = program.types.scalars(subject);
    if (choices !== null) {
        for (let i: uint32 = 0; i < scalarCount; i += 1) {
            if (choices.at(i) && !test(scalarKind(i))) {
                return false;
            }
        }
        return true;
    }
    if (range.every || range.types.count() === 0) {
        return false;
    }
    for (let i: uint32 = 0; i < range.types.count(); i += 1) {
        if (!test(program.types.kind(range.types.at(i)))) {
            return false;
        }
    }
    return true;
}

function scalar(kind: Kind): boolean {
    return scalarName(kind) !== null;
}

// `char` is a uint in C#.
function number(kind: Kind): boolean {
    return numeric(kind) !== null || kind.same(kindChar);
}

function integral(kind: Kind): boolean {
    const domain = numeric(kind);
    return kind.same(kindChar) || (domain !== null && !floating(domain));
}

function float(kind: Kind): boolean {
    const domain = numeric(kind);
    return domain !== null && floating(domain);
}
