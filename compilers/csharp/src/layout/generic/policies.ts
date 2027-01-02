// The structs that answer members and hold numbers. Each pair of a type and a member is one struct in the program, and
// each generic form with a member is one too:
//     struct HashRow : HashItems<Row>
//     struct HashWrap<K, KHash> : HashItems<Wrap<K>> where KHash : struct, HashItems<K>
//     struct SameMaybe<T, TSame> : SameItems<Maybe<T>> where TSame : struct, SameItems<T>
//     struct NoClone<T> : CloneItems<T>
// Shared lists what a supplier names, so nothing here looks at a body. Copy and end have the structs of the runtime.
import type { ExternalId, InstanceId } from "@core/storage/key";
import type { DeclarationId } from "@names/declarations/declaration";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Supplied, TestAnswer } from "@program/targets/needs/answers";
import { Constant, type Fact, type NeedId, type Subject } from "@program/targets/needs/need";
import type { PrimitiveWitness } from "@types/domains/operators";
import type { TypeId } from "@types/rows/type-rows";
import { typeOwner } from "../application.js";
import type { Asked } from "./heads.js";
import { formApplied, formNumber } from "./supplies.js";

// The closed type of the source.
export const policyClosed: uint32 = 0;
// A class with parameters. The struct has those of the class.
export const policyClass: uint32 = 1;
// `T | null` for the comparison of T.
export const policyOptional: uint32 = 2;
// A computed number.
export const policyNumber: uint32 = 3;
// A type for which no call is left. The member throws.
export const policyExcluded: uint32 = 4;

export class PolicyStruct {
    readonly kind: uint32;
    // The closed type, the number term, or one application of the class.
    readonly term: TypeId;
    readonly need: NeedId;
    // Whether the number names the type itself: typeid<T>().
    readonly identity: boolean;
    // Null for a number.
    readonly member: uint32 | null;
    // The interface of the member as this type answers it: Rule<K, V>.
    readonly contract: Subject | null;
    readonly owner: DeclarationId | null;
    // The function that the member calls. Null for an operation of C#, for a test and for a number.
    readonly answer: InstanceId | ExternalId | null;
    // The operation of C# that answers a member of a bound, as `+` answers Add for a number.
    readonly primitive: PrimitiveWitness | null;
    // For a test: one answer for every value of the type, or the alternatives of a union that pass.
    readonly constant: boolean | null;
    readonly passing: TypeId[];
    name: string;

    constructor(kind: uint32, row: Supplied, identity: boolean, member: uint32 | null, owner: DeclarationId | null) {
        this.kind = kind;
        this.identity = identity;
        this.term = row.term;
        this.need = row.need;
        this.member = member;
        this.contract = row.contract;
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
            const member = asked.members.number(row.need);
            const fact: borrow<Fact> = asked.requirements.need(row.need).fact;
            if (member === null && !is<Constant>(fact)) {
                continue;
            }
            const identity = is<Constant>(fact) && fact.identity;
            if (row.excluded !== null) {
                this.add(policyExcluded, row, identity, member, null);
            } else if (row.form === null) {
                this.add(policyClosed, row, identity, member, null);
            } else if (row.form === formNumber) {
                this.add(policyNumber, row, identity, member, null);
            } else if (row.form === formApplied) {
                const owner = typeOwner(program, source, row.term);
                this.add(owner === null ? policyOptional : policyClass, row, identity, member, owner);
            }
        }
    }

    private add(
        this: mut<Policies>,
        kind: uint32,
        row: Supplied,
        identity: boolean,
        member: uint32 | null,
        owner: DeclarationId | null,
    ): void {
        const key = keyOf(kind, owner === null ? row.term.position : owner.position, member, row.contract);
        if (!this.index.containsKey(key)) {
            this.index.set(key, this.rows.len());
            this.rows.push(new PolicyStruct(kind, row, identity, member, owner));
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

    // The struct for a closed type.
    closed(asked: Asked, type: TypeId, need: NeedId, contract: Subject | null): borrow<PolicyStruct, this> {
        return this.found(keyOf(policyClosed, type.position, asked.members.number(need), contract));
    }

    // The struct for a term with parameters of the caller.
    built(program: Program, source: Definitions, asked: Asked, type: TypeId, need: NeedId): borrow<PolicyStruct, this> {
        const member = asked.members.number(need);
        if (member === null) {
            return this.found(keyOf(policyNumber, type.position, null, null));
        }
        const owner = typeOwner(program, source, type);
        return this.found(
            owner === null ? keyOf(policyOptional, 0, member, null) : keyOf(policyClass, owner.position, member, null),
        );
    }

    excluded(asked: Asked, need: NeedId): borrow<PolicyStruct, this> {
        return this.found(keyOf(policyExcluded, 0, asked.members.number(need), null));
    }

    private found(key: string): borrow<PolicyStruct, this> {
        const at = this.index.get(key);
        if (at === null) {
            throw new Error("A supplier without a row in the list of shared");
        }
        return this.rows[at];
    }
}

// A closed type can answer one interface twice, as Rule<int32> and as Rule<string>. Each is a struct. A struct with
// parameters serves every contract of its class, since the contract is written with them.
function keyOf(kind: uint32, term: uint32, member: uint32 | null, contract: Subject | null): string {
    const question = member === null ? "number" : `${member}`;
    switch (kind) {
        case policyClosed:
            return `closed ${term} ${question} ${contract === null ? "" : `${contract.position}`}`;
        case policyOptional:
        case policyExcluded:
            return `${kind} ${question}`;
        default:
            return `${kind} ${term} ${question}`;
    }
}
