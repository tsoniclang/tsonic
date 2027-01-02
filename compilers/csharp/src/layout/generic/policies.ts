// The structs that answer members and hold numbers. Each pair of a type and a member is one struct in the program, and
// each generic form with a member is one too:
//     struct HashRow : HashItems<Row>
//     struct HashWrap<K, KHash> : HashItems<Wrap<K>> where KHash : struct, HashItems<K>
//     struct SameMaybe<T, TSame> : SameItems<Maybe<T>> where TSame : struct, SameItems<T>
//     struct NoClone<T> : CloneItems<T>
// Shared lists what a supplier names, so nothing here looks at a body. Copy and end have the structs of the runtime.
import { Id } from "@base/identity/id";
import { type ExternalId, type InstanceId, RequirementKey } from "@core/storage/key";
import type { DeclarationId } from "@names/declarations/declaration";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Implementation, Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Supplied, TestAnswer } from "@program/targets/needs/answers";
import { Call, Constant, type Fact, Native, type NeedId, type Subject } from "@program/targets/needs/need";
import { kindNominal } from "@types/domains/domains";
import type { PrimitiveWitness } from "@types/domains/operators";
import { ClassType, InterfaceType, TypeId, type TypeRow } from "@types/rows/type-rows";
import { typeOwner } from "../application.js";
import { ownStructs } from "./answers.js";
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
    contract: Subject | null;
    // The struct of the type itself has the member. Nothing else is written for it.
    native: boolean;
    // One object holds it: MultiplyOf<R>.Default.
    oneObject: boolean;
    // Wrap<K, R>, as the methods of the class have it.
    self: TypeId | null;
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
        this.native = false;
        this.oneObject = false;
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
            const member = asked.members.number(row.need);
            const fact: borrow<Fact> = asked.requirements.need(row.need).fact;
            if (member === null && !is<Constant>(fact)) {
                continue;
            }
            if (is<Native>(asked.requirements.answer(row.need))) {
                const asks = is<Call>(fact) && is<RequirementKey>(fact.open);
                const range = asked.requirements.range(row.need);
                if (asks && row.excluded === null && !ownStructs(program, range)) {
                    this.add(policyClosed, row, false, member, null);
                    const at = this.index.get(keyOf(policyClosed, row.term.position, member, row.contract));
                    if (at !== null) {
                        this.rows[at].oneObject = true;
                    }
                } else if (asks && row.excluded === null) {
                    this.own(row, member, typeOwner(program, source, row.term), program);
                }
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

    // A struct with parameters answers as its class declares it, whatever application is called.
    private own(
        this: mut<Policies>,
        row: Supplied,
        member: uint32 | null,
        owner: DeclarationId | null,
        program: Program,
    ): void {
        const key = `own ${owner === null ? row.term.position : owner.position} ${member ?? 0}`;
        if (this.index.containsKey(key)) {
            return;
        }
        let item = new PolicyStruct(owner === null ? policyClosed : policyClass, row, false, member, owner);
        item.native = true;
        if (owner !== null) {
            item.contract = declaredContract(program, owner, row);
            item.self = declaredSelf(program, owner);
        }
        this.index.set(key, this.rows.len());
        this.rows.push(move(item));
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

// Rule<K, uint32> for `class Wrap<K, R> implements Rule<K, uint32>`.
function declaredContract(program: Program, owner: DeclarationId, row: Supplied): TypeId {
    const contract = row.contract;
    const asked = is<TypeId>(contract) ? program.types.nominalOwner(contract) : null;
    const rows: borrow<List<Implementation>> = program.rows.implementations;
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const item = rowAt(rows, i);
        if (
            (asked === null || item.contract.same(asked)) &&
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
