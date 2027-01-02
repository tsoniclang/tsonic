// The types that answer each member, and the numbers that are types. A struct of the program has the member itself:
//     struct Wrap<K, R> : KeepsItems<Wrap<K, R>, K>
// The function of the member names every other type:
//     if (typeof(T) == typeof(int)) return Numbers.Hash((int)(object)value!);
// Shared lists the closed types, so nothing here looks at a body.
import { type ExternalId, type InstanceId, RequirementKey } from "@core/storage/key";
import type { DeclarationId } from "@names/declarations/declaration";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Supplied, TestAnswer } from "@program/targets/needs/answers";
import { Call, Constant, type Fact, Native, type NeedId, type Subject } from "@program/targets/needs/need";
import type { Provider } from "@program/targets/needs/range";
import type { PrimitiveWitness } from "@types/domains/operators";
import { kindNominal } from "@types/domains/domains";
import { TypeId } from "@types/rows/type-rows";
import { typeOwner } from "../application.js";
import { openStruct } from "../class.js";
import type { Asked } from "./heads.js";
import { formNumber } from "./supplies.js";

// A closed type in the function of a member.
export const answerClosed: uint32 = 0;
// A struct of the program with the member. One with parameters has them in the answer too.
export const answerOwn: uint32 = 1;
// A number: struct Number4.
export const answerNumber: uint32 = 2;
// A computed number: struct Less1<N>.
export const answerComputed: uint32 = 3;

export class AnswerRow {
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

export class AnswerRows {
    private rows: AnswerRow[];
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
                        this.add(computed ? answerComputed : answerNumber, row, null);
                    }
                }
                continue;
            }
            if (is<Call>(fact) && is<RequirementKey>(fact.open) && openStruct(program, row.term)) {
                this.own(program, source, asked, row, member);
            } else if (row.form === null) {
                this.add(answerClosed, row, member);
            }
        }
    }

    // A struct with parameters answers as its class declares it, whatever application is called.
    private own(
        this: mut<AnswerRows>,
        program: Program,
        source: Definitions,
        asked: Asked,
        row: Supplied,
        member: uint32,
    ): void {
        const owner = typeOwner(program, source, row.term);
        let item = new AnswerRow(answerOwn, row, member, owner);
        if (owner !== null) {
            const declared = declaredProvider(program, asked, row, owner);
            item.contract = declared.contract;
            item.self = declared.receiver;
        }
        const contract = item.contract;
        const at = owner === null ? `${row.term.position}` : `class ${owner.position}`;
        const key = `own ${at} ${member} ${contract === null ? "" : `${contract.position}`}`;
        if (!this.index.containsKey(key)) {
            this.index.set(key, this.rows.len());
            this.rows.push(move(item));
        }
    }

    private add(this: mut<AnswerRows>, kind: uint32, row: Supplied, member: uint32 | null): void {
        const key = keyOf(kind, row.term, member, row.contract);
        if (!this.index.containsKey(key)) {
            this.index.set(key, this.rows.len());
            this.rows.push(new AnswerRow(kind, row, member, null));
        }
    }

    count(): uint32 {
        return this.rows.len();
    }

    at(number: uint32): borrow<AnswerRow, this> {
        return this.rows[number];
    }

    name(this: mut<AnswerRows>, number: uint32, name: string): void {
        this.rows[number].name = name;
    }

    // The struct of a closed number, or of a computed one.
    number(term: TypeId, computed: boolean): borrow<AnswerRow, this> {
        const at = this.index.get(keyOf(computed ? answerComputed : answerNumber, term, null, null));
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

// What the class itself declares: Wrap<K, R> as Rule<K, uint32>. A class can declare Rule<int32> and Rule<string>, and what
// each of them fixes tells them apart.
function declaredProvider(program: Program, asked: Asked, row: Supplied, owner: DeclarationId): Provider {
    const contract = row.contract;
    const wanted = is<TypeId>(contract) ? contract : null;
    const fact: borrow<Fact> = asked.requirements.need(row.need).fact;
    const key = is<Call>(fact) ? fact.open : null;
    if (!is<RequirementKey>(key)) {
        throw new Error("A class answers only a member of an interface");
    }
    const providers = asked.requirements.providers(program.types.nominalOwner(key.contract), 0);
    for (let i: uint32 = 0; i < rowCount(providers); i += 1) {
        const item = rowAt(providers, i);
        const declared = item.contract;
        if (
            program.types.kind(item.receiver).same(kindNominal) &&
            program.types.nominalOwner(item.receiver).same(owner) &&
            declared !== null &&
            (wanted === null || answers(program, declared, wanted))
        ) {
            return item;
        }
    }
    throw new Error("A class that answers without the contract that it declares");
}

function answers(program: Program, declared: TypeId, asked: TypeId): boolean {
    for (let i: uint32 = 0; i < program.types.argumentCount(declared); i += 1) {
        const own = program.types.argument(declared, i);
        if (!program.types.open(own) && !own.same(program.types.argument(asked, i))) {
            return false;
        }
    }
    return true;
}
