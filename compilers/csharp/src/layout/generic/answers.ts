// How C# expresses each need of a generic definition. The table is in design/hld/01d-generic-answers.md. An answer comes
// from the need and its range alone: no application, no name and no library enters.
import type { Id } from "@base/identity/id";
import { type ExternalKey, OverloadKey, RequirementKey } from "@core/storage/key";
import { WrappingOperator } from "@names/declarations/core";
import { createList } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Callable, type Target } from "@program/targets/control/bodies";
import type { Definitions } from "@program/targets/definitions";
import { type Language, Part, Supply } from "@program/targets/needs/answers";
import {
    type Answer,
    Call,
    Constant,
    Choice,
    Copy,
    End,
    type Fact,
    Lend,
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
import {
    floating,
    type Kind,
    kindApplication,
    kindArray,
    kindChar,
    kindNominal,
    kindUnion,
    kindVariable,
    numeric,
} from "@types/domains/domains";
import { Relation } from "@types/domains/operators";
import type { Types } from "@types/formation/formation";
import { carrierWord } from "@types/rows/carrier";
import { InterfaceType, type TypeId, Variable } from "@types/rows/type-rows";
import { inlineValue, openStruct, scalarName } from "../class.js";
import type { Operations } from "./operation.js";
import { contained, formInput, nameless, suppliesOf } from "./supplies.js";

export class CSharpLanguage implements Language {
    private readonly program: borrow<Program, program>;
    private readonly source: borrow<Definitions, source>;
    private readonly natives: borrow<Operations, natives>;
    private readonly needs: borrow<Needs, needs>;
    private readonly table: Rules;
    private readonly unable: Id<Rule>;
    private readonly constant: Id<Rule>;
    private readonly field: Id<Rule>;
    private readonly choice: Id<Rule>;

    constructor(program: Program, source: Definitions, natives: Operations, needs: Needs) {
        this.program = program;
        this.source = source;
        this.natives = natives;
        this.needs = needs;
        let table = new Rules();
        this.unable = table.add("A type that cannot answer an interface");
        this.constant = table.add("A value known at compile time");
        this.field = table.add("A field whose type C# cannot write");
        this.choice = table.add("A choice at compile time");
        this.table = move(table);
    }

    rules(): borrow<Rules, this> {
        return this.table;
    }

    answer(need: Need, range: Range): Answer {
        const fact: borrow<Fact> = need.fact;
        if (is<Call>(fact)) {
            return this.called(fact, range);
        }
        if (is<Operate>(fact)) {
            return this.by(operates(this.program, fact, range), this.unable);
        }
        if (is<Copy | End>(fact)) {
            // `T extends Copy` has a copy without a call, and no end.
            const shape = this.program.types.at(need.subject).shape;
            const plain =
                (is<Variable>(shape) && this.program.implicit(need.subject)) || every(this.program, range, scalar);
            return this.by(plain, this.unable);
        }
        if (is<Lend>(fact)) {
            return new Native();
        }
        if (is<Constant>(fact)) {
            // A number of type T: T.CreateTruncating(1).
            return this.by(!fact.identity && every(this.program, range, number), this.constant);
        }
        if (is<Shape>(fact)) {
            return this.shape(need.subject);
        }
        // `value === null` reads Maybe<T>.HasValue, whatever T is.
        const native = is<Choice>(fact) && (fact.absence || this.tagged(need.subject, fact));
        return this.by(native, this.choice);
    }

    supply(id: NeedId, need: Need, subject: TypeId, grows: boolean): Supply {
        return grows
            ? new Supply(formInput, createList<Part>())
            : suppliesOf(this.program, this.source, id, need, subject);
    }

    // Map<K, V, KItems> has the policy of K in its type, so its methods need none of their own.
    onClass(need: Need): boolean {
        return true;
    }

    private by(native: boolean, rule: Id<Rule>): Answer {
        return native ? new Native() : new Parameter(rule);
    }

    // Whether the tag of the union answers: the test names some of its alternatives, and no two of them can be one type.
    private tagged(subject: TypeId, choice: Choice): boolean {
        const types: borrow<Types> = this.program.types;
        if (choice.disposal || !types.kind(subject).same(kindUnion) || !distinctArms(types, subject)) {
            return false;
        }
        const question = this.needs.test(choice.test);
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

    private called(call: Call, range: Range): Answer {
        const target: borrow<Target> = call.target;
        if (is<Callable>(target)) {
            return new Native();
        }
        if (is<Id<ExternalKey>>(target)) {
            return this.by(this.natives.first(target) !== null, this.unable);
        }
        if (is<RequirementKey>(call.open)) {
            const native = ownStructs(this.program, range) || oneObject(this.program, call.open, range);
            return this.by(native, this.unable);
        }
        // The type of an argument chooses among several functions, and C# would choose before it knows the type.
        return this.by(!is<OverloadKey>(call.open), this.unable);
    }

    // `T | null`, a class, a record and a union are structs with the same parameters, and a function type is a class with
    // the types of its inputs and its result. The type of a list has the policy of
    // its elements, a record that only a function writes has those of its parameters, and a fixed list or F<T> has no C# name at all.
    private shape(subject: TypeId): Answer {
        const program: borrow<Program> = this.program;
        if (nameless(program, this.source, subject)) {
            return new Parameter(this.unable);
        }
        if (inlineValue(program, subject)) {
            return new Native();
        }
        const kind = program.types.kind(subject);
        const fixed = kind.same(kindArray);
        const carrier = program.types.carrier(subject);
        // .NET adds atomically for each type of number, and has no such function for a number of type T.
        const word = carrier !== null && carrier.kind.same(carrierWord);
        if (word || fixed || kind.same(kindApplication)) {
            return new Parameter(this.field);
        }
        return this.by(!contained(program, this.source, subject), this.unable);
    }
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

// Every type in the range is a class of the program that C# stores as a struct, and it answers the interface once and
// under no condition beside the bounds of its own declaration.
export function ownStructs(program: Program, range: Range): boolean {
    if (range.every || !range.uniform || range.types.count() === 0) {
        return false;
    }
    for (let i: uint32 = 0; i < range.types.count(); i += 1) {
        if (!openStruct(program, range.types.at(i))) {
            return false;
        }
    }
    return true;
}

// One static object for each type can answer. .NET shares one machine body for all reference types, and one for the
// applications of a struct whose arguments are reference types. A shared body would look the object up at each call. Two types of the source that are one type of C#
// would share one object.
export function staticTypes(program: Program, range: Range): boolean {
    if (range.every || !range.uniform || range.types.count() === 0) {
        return false;
    }
    let names = new Set<string>();
    for (let i: uint32 = 0; i < range.types.count(); i += 1) {
        const type = range.types.at(i);
        const name = scalarName(program.types.kind(type));
        if (name === null) {
            if (!openStruct(program, type) || program.types.argumentCount(type) !== 0) {
                return false;
            }
        } else if (!names.insert(name)) {
            return false;
        }
    }
    return true;
}

// A bound that numbers answer beside own structs: MultiplyOf<R>.Default.Multiply(in left, in right). A parameter of the
// interface or of the member itself would bring a second type into the object, which may be a reference type.
export function oneObject(program: Program, asked: RequirementKey, range: Range): boolean {
    if (ownStructs(program, range) || !staticTypes(program, range) || asked.actuals.count !== 0) {
        return false;
    }
    const shape = program.types.at(asked.contract).shape;
    if (!is<InterfaceType>(shape)) {
        return false;
    }
    for (let i: uint32 = 0; i < shape.actuals.count; i += 1) {
        const type = program.types.argument(shape.actuals, i);
        if (!type.same(asked.owner) && scalarName(program.types.kind(type)) === null) {
            return false;
        }
    }
    return true;
}

// .NET has the operators of numbers as interfaces. `string` and `bool` have none of them.
function operates(program: Program, fact: Operate, range: Range): boolean {
    const form = fact.operation;
    const numbers = every(program, range, number);
    if (is<Relation>(form)) {
        return numbers;
    }
    if (is<NumericOperator | WrappingOperator>(form)) {
        return numbers;
    }
    // CreateTruncating turns 300.7 into the byte 255, where the closed conversion of C# gives 0.
    const second = fact.second;
    if (!numbers || second === null) {
        return false;
    }
    const kind = program.types.kind(second);
    return fact.destinationFirst
        ? integral(kind) || every(program, range, float)
        : every(program, range, integral) || float(kind);
}

function every(program: Program, range: Range, test: (kind: Kind) => boolean): boolean {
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

// Numbers, `boolean` and `char`. They have no end, their copy is the plain copy of C#, and an exchange takes them all.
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
