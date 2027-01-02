// The types that answer each member, and the numbers that are types. A struct of the program has the member itself:
//     struct Wrap<K, R> : KeepsItems<Wrap<K, R>, K>
// The function of the member names every other type:
//     if (typeof(T) == typeof(int)) return Numbers.Hash((int)(object)value!);
// Shared lists the closed types, so nothing here looks at a body.
import { Id } from "@base/identity/id";
import { type ExternalId, type InstanceId, RequirementKey } from "@core/storage/key";
import type { DeclarationId } from "@names/declarations/declaration";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Implementation, Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Supplied, TestAnswer } from "@program/targets/needs/answers";
import { Call, Constant, type Fact, Native, type NeedId, type Subject } from "@program/targets/needs/need";
import type { PrimitiveWitness } from "@types/domains/operators";
import { kindNominal } from "@types/domains/domains";
import { ClassType, InterfaceType, TypeId, type TypeRow } from "@types/rows/type-rows";
import { typeOwner } from "../application.js";
import { openStruct } from "../class.js";
import type { Asked } from "./heads.js";
import { formNumber } from "./supplies.js";

// A closed type in the function of a member.
export const policyClosed: uint32 = 0;
// A struct of the program with the member. One with parameters has them in the answer too.
export const policyOwn: uint32 = 1;
// A number: struct Number4.
export const policyNumber: uint32 = 2;
// A computed number: struct Less1<N>.
export const policyComputed: uint32 = 3;

export class PolicyStruct {
    readonly kind: uint32;
    // The closed type, the number term, or one application of the class.
    readonly term: TypeId;
    readonly need: NeedId;
    // Null for a number.
    readonly member: uint32 | null;
    // The interface of the member as this type answers it: Rule<K, V>.
    contract: Subject | null;
    // Wrap<K, R>, as the methods of the class have it.
    self: TypeId | null;
    // Null for a closed type.
    readonly owner: DeclarationId | null;
    // The function that the member calls. Null for an operation of C#, for a test and for a number.
    readonly answer: InstanceId | ExternalId | null;
    // The operation of C# that answers a member of a bound, as `+` answers Add for a number.
    readonly primitive: PrimitiveWitness | null;
    // For a test: one answer for every value of the type, or the alternatives of a union that pass.
    readonly constant: boolean | null;
    readonly passing: TypeId[];
    // The struct of a number.
    name: string;

    constructor(kind: uint32, row: Supplied, member: uint32 | null, owner: DeclarationId | null) {
        this.kind = kind;
        this.term = row.term;
        this.need = row.need;
        this.member = member;
        this.contract = row.contract;
        this.self = null;
        this.owner = owner;
        this.answer = row.answer;
        this.primitive = row.primitive;
        const test: borrow<TestAnswer | null> = row.test;
        let passing: TypeId[] = [];
        for (let i: uint32 = 0; test !== null && i < test.yes.count(); i += 1) {
            passing.push(test.yes.at(i));
        }
        this.constant = test === null ? null : test.constant;
        this.passing = move(passing);
        this.name = "";
    }
}

export class Policies {
    private rows: PolicyStruct[];
    private index: Map<string, uint32>;

    constructor(program: Program, source: Definitions, asked: Asked) {
        this.rows = [];
        this.index = new Map<string, uint32>();
        const supplied: borrow<List<Supplied>> = asked.requirements.supplied();
        for (let i: uint32 = 0; i < rowCount(supplied); i += 1) {
            const row: borrow<Supplied> = rowAt(supplied, i);
            if (row.excluded !== null) {
                continue;
            }
            const member = asked.members.number(row.need);
            const fact: borrow<Fact> = asked.requirements.need(row.need).fact;
            if (member === null) {
                if (is<Constant>(fact) && !is<Native>(asked.requirements.answer(row.need))) {
                    const computed = row.form !== null && row.form === formNumber;
                    if (computed || row.form === null) {
                        this.add(computed ? policyComputed : policyNumber, row, null);
                    }
                }
                continue;
            }
            if (is<Call>(fact) && is<RequirementKey>(fact.open) && openStruct(program, row.term)) {
                this.own(program, source, row, member);
            } else if (row.form === null) {
                this.add(policyClosed, row, member);
            }
        }
    }

    // A struct with parameters answers as its class declares it, whatever application is called.
    private own(this: mut<Policies>, program: Program, source: Definitions, row: Supplied, member: uint32): void {
        const owner = typeOwner(program, source, row.term);
        let item = new PolicyStruct(policyOwn, row, member, owner);
        if (owner !== null) {
            item.contract = declaredContract(program, owner, row);
            item.self = declaredSelf(program, owner);
        }
        const contract = item.contract;
        const at = owner === null ? `${row.term.position}` : `class ${owner.position}`;
        const key = `own ${at} ${member} ${contract === null ? "" : `${contract.position}`}`;
        if (!this.index.containsKey(key)) {
            this.index.set(key, this.rows.len());
            this.rows.push(move(item));
        }
    }

    private add(this: mut<Policies>, kind: uint32, row: Supplied, member: uint32 | null): void {
        const key = keyOf(kind, row.term, member, row.contract);
        if (!this.index.containsKey(key)) {
            this.index.set(key, this.rows.len());
            this.rows.push(new PolicyStruct(kind, row, member, null));
        }
    }

    count(): uint32 {
        return this.rows.len();
    }

    at(number: uint32): borrow<PolicyStruct, this> {
        return this.rows[number];
    }

    name(this: mut<Policies>, number: uint32, name: string): void {
        this.rows[number].name = name;
    }

    // The struct of a closed number, or of a computed one.
    number(term: TypeId, computed: boolean): borrow<PolicyStruct, this> {
        const at = this.index.get(keyOf(computed ? policyComputed : policyNumber, term, null, null));
        if (at === null) {
            throw new Error("A number without a row in the list of shared");
        }
        return this.rows[at];
    }
}

// A closed type can answer one interface twice, as Rule<int32> and as Rule<string>.
function keyOf(kind: uint32, term: TypeId, member: uint32 | null, contract: Subject | null): string {
    const question = member === null ? "" : `${member} ${contract === null ? "" : `${contract.position}`}`;
    return `${kind} ${term.position} ${question}`;
}

// Rule<K, uint32> for `class Wrap<K, R> implements Rule<K, uint32>`.
function declaredContract(program: Program, owner: DeclarationId, row: Supplied): TypeId {
    const contract = row.contract;
    const asked = is<TypeId>(contract) ? contract : null;
    const rows: borrow<List<Implementation>> = program.rows.implementations;
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const item = rowAt(rows, i);
        if (
            (asked === null || answers(program, item, asked)) &&
            program.types.kind(item.receiver).same(kindNominal) &&
            program.types.nominalOwner(item.receiver).same(owner)
        ) {
            const type = contractType(program, item);
            if (type !== null) {
                return type;
            }
        }
    }
    throw new Error("A class that answers without the contract that it declares");
}

// A class can declare Rule<int32> and Rule<string>. What each of them fixes tells them apart.
function answers(program: Program, item: Implementation, asked: TypeId): boolean {
    if (!item.contract.same(program.types.nominalOwner(asked))) {
        return false;
    }
    for (let i: uint32 = 0; i < item.actuals.count; i += 1) {
        const own = program.types.argument(item.actuals, i);
        if (!program.types.open(own) && !own.same(program.types.argument(asked, i))) {
            return false;
        }
    }
    return true;
}

function contractType(program: Program, item: Implementation): TypeId | null {
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const shape = program.types.at(type).shape;
        if (!is<InterfaceType>(shape) || !shape.declaration.same(item.contract)) {
            continue;
        }
        let same = shape.actuals.count === item.actuals.count;
        for (let j: uint32 = 0; same && j < item.actuals.count; j += 1) {
            same = program.types.argument(shape.actuals, j).same(program.types.argument(item.actuals, j));
        }
        if (same) {
            return type;
        }
    }
    return null;
}

function declaredSelf(program: Program, owner: DeclarationId): TypeId {
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const shape = program.types.at(type).shape;
        if (!is<ClassType>(shape) || !shape.declaration.same(owner)) {
            continue;
        }
        let own = true;
        for (let j: uint32 = 0; own && j < shape.actuals.count; j += 1) {
            const formal = program.types.parameterAt(owner, j);
            own = formal !== null && program.types.argument(shape.actuals, j).same(formal);
        }
        if (own) {
            return type;
        }
    }
    throw new Error("A class without the type of its receiver");
}
