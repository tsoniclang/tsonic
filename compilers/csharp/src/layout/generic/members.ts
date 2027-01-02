// The questions that a generic body asks of a type and for which C# has no operator or property. One question is one member
// in the whole program, so the K and the V of a class share `interface HashItems<T>` and `CompilerServices.Hash<T>`. Shared
// numbers the questions and gives each its word. C# adds the name of its member and the types that it has.
import { OverloadKey, RequirementKey } from "@core/storage/key";
import type { DeclarationId } from "@names/declarations/declaration";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Requirements } from "@program/targets/needs/carry";
import { type Member, type MemberForms, Members as Questions } from "@program/targets/needs/members";
import { Call, Choice, Constant, type Fact, type Need, type NeedId, Operate } from "@program/targets/needs/need";
import type { Range } from "@program/targets/needs/range";
import type { Needs } from "@program/targets/needs/sites";
import type { OpenForm } from "@types/builtins/open-numbers";
import { TypeId } from "@types/rows/type-rows";
import { distinct, identifierKey } from "../../tree/item.js";
import { title } from "../platform.js";
import { bounded, operates, tellsItself } from "./answers.js";
import { equality } from "./supplies.js";

// The types of a member besides the one that answers.
export const withNothing: uint32 = 0;
// K and V of Rule<K, V>.
export const withContract: uint32 = 1;
// The inputs and the result of a function with one body for each type of its argument: HashItems<T1, TResult>.
export const withSignature: uint32 = 2;
// The second operand or the destination, if it is another type: ShiftLeftItems<T, U>.
export const withSecond: uint32 = 3;

// A member of a bound has the one declaration of its interface. Every other member is an operation or a test.
export class MemberRow implements ImplicitlyCopyable {
    readonly name: string;
    // A need that asks it. All needs of one member have the same fact.
    readonly need: NeedId;
    // The interface whose parameters the member has: Rule<K, V>.
    readonly contract: DeclarationId | null;
    // Its member. Null for an operation or a test.
    readonly declaration: DeclarationId | null;
    readonly types: uint32;

    constructor(name: string, member: Member, types: uint32) {
        this.name = name;
        this.need = member.need;
        this.contract = member.contract;
        this.declaration = member.declaration;
        this.types = types;
    }
}

class NativeForms implements MemberForms {
    private readonly program: borrow<Program, program>;
    private readonly source: borrow<Definitions, source>;
    private readonly needs: borrow<Needs, needs>;

    constructor(program: Program, source: Definitions, needs: Needs) {
        this.program = program;
        this.source = source;
        this.needs = needs;
    }

    // Whether C# has no operator, property or function of the runtime for the question.
    asks(need: Need, range: Range): boolean {
        const fact: borrow<Fact> = need.fact;
        if (is<Call>(fact)) {
            return is<RequirementKey | OverloadKey>(fact.open);
        }
        if (is<Choice>(fact)) {
            // `value === null` reads Maybe<T>.HasValue, whatever T is.
            return !fact.absence && !tellsItself(this.program, this.source, this.needs, need.subject, fact);
        }
        if (is<Operate>(fact)) {
            return !equality(fact) && !operates(this.program, need.subject, fact, range);
        }
        return is<Constant>(fact) && fact.identity;
    }

    bounded(need: Need, range: Range): boolean {
        return bounded(this.program, need, range);
    }
}

export class Members {
    private readonly questions: Questions;
    private rows: MemberRow[];

    constructor(program: Program, source: Definitions, requirements: Requirements, style: boolean) {
        const needs = requirements.declared();
        this.questions = new Questions(program, requirements, new NativeForms(program, source, needs));
        this.rows = [];
        let taken = new Set<string>();
        for (const name of ["Copy", "Release"]) {
            taken.insert(name);
        }
        for (let i: uint32 = 0; i < this.questions.count(); i += 1) {
            const member: borrow<Member> = this.questions.at(i);
            const name = distinct(identifierKey(title(member.word, style)), taken);
            this.rows.push(new MemberRow(name, member, typesOf(program, needs.at(member.need))));
        }
    }

    // Whether a function names the types that answer: CompilerServices.Hash<K>(in key). A number, a text or a type of .NET
    // answers the member too.
    asked(number: uint32): boolean {
        return this.questions.asked(number);
    }

    // Whether a declaration names the interface of the member: where R : struct, KeepsItems<R, K>. Every type answers it.
    bound(number: uint32): boolean {
        return this.questions.bound(number);
    }

    // Null for a need that no member answers, such as copy and end.
    number(need: NeedId): uint32 | null {
        return this.questions.number(need);
    }

    at(number: uint32): MemberRow {
        return this.rows[number];
    }

    count(): uint32 {
        return this.rows.len();
    }
}

function typesOf(program: Program, need: Need): uint32 {
    const fact: borrow<Fact> = need.fact;
    if (is<Call>(fact)) {
        const open = fact.open;
        return is<RequirementKey>(open) ? withContract : is<OverloadKey>(open) ? withSignature : withNothing;
    }
    if (!is<Operate>(fact)) {
        return withNothing;
    }
    // I(code): the name of the member has the fixed input, FromUint.
    if (fact.destinationFirst) {
        return withNothing;
    }
    const form: borrow<OpenForm> = fact.operation;
    const second = fact.second;
    const other = is<TypeId>(form) ? program.types.open(form) : second !== null && !second.same(need.subject);
    return other ? withSecond : withNothing;
}
