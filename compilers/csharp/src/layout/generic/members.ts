// The members of the policies. One question to a type is one member in the whole program, so the policies of K and of V
// share `interface HashItems<T>`. Copy and end are no members: every policy has them from `Items<T>`.
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { RequirementKey } from "@core/storage/key";
import type { DeclarationId } from "@names/declarations/declaration";
import { WrappingOperator } from "@names/declarations/core";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Needs } from "@program/targets/needs/sites";
import { Call, Choice, type Fact, type Need, type NeedId, Operate } from "@program/targets/needs/need";
import { NumericOperator } from "@syntax/tokens/operators";
import { Relation } from "@types/domains/operators";
import { ClassType, InterfaceType } from "@types/rows/type-rows";
import { distinct, identifierKey } from "../../tree/item.js";
import { scalarName } from "../class.js";
import { title } from "../platform.js";

// A member of a bound has the one declaration of its interface. Every other member is an operation or a test.
export class PolicyMember implements ImplicitlyCopyable {
    readonly name: string;
    // A need that asks it. All needs of one member have the same fact.
    readonly need: NeedId;
    // The interface whose parameters the member has: Rule<K, V>.
    readonly contract: DeclarationId | null;
    // Its member. Null for an operation or a test.
    readonly declaration: DeclarationId | null;

    constructor(name: string, need: NeedId, contract: DeclarationId | null, declaration: DeclarationId | null) {
        this.name = name;
        this.need = need;
        this.contract = contract;
        this.declaration = declaration;
    }
}

export class Members {
    private rows: PolicyMember[];
    // By need: its member plus one.
    private index: Uint32Vector;

    constructor(program: Program, needs: Needs, style: boolean) {
        this.rows = [];
        const count = needs.count();
        this.index = zeros(count);
        let known = new Map<string, uint32>();
        let taken = new Set<string>();
        for (const name of ["Releases", "Copy", "Release", "Called", "Enter"]) {
            taken.insert(name);
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const id = new Id<Need>(i);
            const need: borrow<Need> = needs.at(id);
            const key = questionOf(program, need.fact);
            if (key === null) {
                continue;
            }
            const old = known.get(key);
            if (old !== null) {
                this.index.replace(i, old);
                continue;
            }
            const fact: borrow<Fact> = need.fact;
            const open = is<Call>(fact) ? fact.open : null;
            const contract = is<RequirementKey>(open) ? program.types.nominalOwner(open.contract) : null;
            const name = distinct(identifierKey(title(nameOf(program, needs, fact), style)), taken);
            this.rows.push(new PolicyMember(name, id, contract, bound(fact)));
            known.set(key, this.rows.len());
            this.index.replace(i, this.rows.len());
        }
    }

    // Null for a need that no member answers, such as copy and end.
    number(need: NeedId): uint32 | null {
        // Shared adds needs for the parts of a type. They are copies and ends.
        if (need.position >= this.index.count()) {
            return null;
        }
        const at = this.index.at(need.position);
        return at === 0 ? null : at - 1;
    }

    at(number: uint32): PolicyMember {
        return this.rows[number];
    }

    count(): uint32 {
        return this.rows.len();
    }
}

// The declaration of the member of an interface, in a call through a bound.
function bound(fact: Fact): DeclarationId | null {
    if (!is<Call>(fact)) {
        return null;
    }
    const open = fact.open;
    return is<RequirementKey>(open) ? open.member : null;
}

// Equal questions have equal text. `===` and `!==` are one question.
function questionOf(program: Program, fact: Fact): string | null {
    const member = bound(fact);
    if (member !== null) {
        return `bound ${member.position}`;
    }
    if (is<Choice>(fact)) {
        return `test ${fact.test}`;
    }
    return is<Operate>(fact) ? `operate ${operationOf(program, fact)}` : null;
}

function nameOf(program: Program, needs: Needs, fact: Fact): string {
    const member = bound(fact);
    if (member !== null) {
        return program.name(member);
    }
    if (is<Choice>(fact)) {
        return testName(program, needs, fact.test);
    }
    return is<Operate>(fact) ? operationOf(program, fact) : "";
}

// IsCopy for is<Copy>(x), IsText and IsSome for a test of alternatives.
function testName(program: Program, needs: Needs, test: uint32): string {
    const question = needs.test(test);
    const type = question.predicate ?? (question.alternatives.count() === 0 ? null : question.alternatives.at(0));
    const shape = type === null ? null : program.types.at(type).shape;
    if (shape !== null && is<ClassType | InterfaceType>(shape)) {
        return "Is" + title(program.name(shape.declaration), true);
    }
    const scalar = type === null ? null : scalarName(program.types.kind(type));
    return "Is" + (scalar === null ? "Chosen" : title(scalar, true));
}

// Same, Less, Add, WrappingAdd, ToUint8.
function operationOf(program: Program, fact: Operate): string {
    const form = fact.operation;
    if (is<Relation>(form)) {
        return relationName(form.label);
    }
    if (is<NumericOperator>(form)) {
        return form.label;
    }
    if (is<WrappingOperator>(form)) {
        return "Wrapping" + form.operator.label;
    }
    return "To" + title(scalarName(program.types.kind(form)) ?? "Number", true);
}

function relationName(label: string): string {
    switch (label) {
        case "less":
            return "Less";
        case "less or equal":
            return "LessOrSame";
        case "greater":
            return "Greater";
        case "greater or equal":
            return "GreaterOrSame";
        default:
            return "Same";
    }
}
