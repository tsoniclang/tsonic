// How Mojo expresses each need of a generic definition. The table is in design/hld/01a-generic-answers.md. Every answer is
// native: a function for all types chooses by the type while Mojo compiles, so a caller passes nothing.
import { OverloadKey, RequirementKey } from "@core/storage/key";
import { WrappingOperator } from "@names/declarations/core";
import type { DeclarationId } from "@names/declarations/declaration";
import { type borrow, is, move, type uint32 } from "@platform/core";
import { createList, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { type Language, type Part, Supply } from "@program/targets/needs/answers";
import type { Requirements } from "@program/targets/needs/carry";
import type { MemberForms } from "@program/targets/needs/members";
import {
    type Answer,
    Call,
    Choice,
    Constant,
    type Fact,
    Native,
    type Need,
    type NeedId,
    Operate,
    Rules,
} from "@program/targets/needs/need";
import { interfaceOf, type Range } from "@program/targets/needs/range";
import { NumericOperator } from "@syntax/tokens/operators";
import { scalarCount, scalarKind } from "@types/builtins/open-numbers";
import { type Kind, numeric } from "@types/domains/domains";
import { Relation, relationEqual, relationNotEqual } from "@types/domains/operators";
import { type TypeId, Variable } from "@types/rows/type-rows";
import { ownStruct } from "../class.js";

export class MojoLanguage implements Language {
    private readonly table: Rules;

    constructor() {
        this.table = new Rules();
    }

    // A rule names a parameter that a target adds. Mojo adds none.
    rules(): borrow<Rules, this> {
        return this.table;
    }

    answer(need: Need, range: Range): Answer {
        return new Native();
    }

    supply(id: NeedId, need: Need, subject: TypeId, grows: boolean): Supply {
        const parts = createList<Part>();
        return new Supply(0, move(parts));
    }

    onClass(need: Need): boolean {
        return false;
    }
}

// Which needs ask a member of the table of shared, and which of these a trait answers without a function between.
export class MojoMembers implements MemberForms {
    private readonly program: borrow<Program, program>;
    private readonly requirements: borrow<Requirements, requirements>;

    constructor(program: Program, requirements: Requirements) {
        this.program = program;
        this.requirements = requirements;
    }

    // The runtime has sameany, copyany and end for every type.
    asks(need: Need, range: Range): boolean {
        const fact: borrow<Fact> = need.fact;
        if (is<Call>(fact)) {
            return is<RequirementKey | OverloadKey>(fact.open);
        }
        if (is<Choice>(fact)) {
            return !fact.absence;
        }
        if (is<Operate>(fact)) {
            return !equality(fact) && !operates(this.program, need.subject, fact, range);
        }
        return is<Constant>(fact) && fact.identity;
    }

    // def ask[R: Rule](rule: R): the parameter itself has the member, since every class that implements the interface is a
    // struct of the program. A number has all its widths in one struct, so an interface that it answers has a function.
    bounded(need: Need, range: Range): boolean {
        const program: borrow<Program> = this.program;
        const fact: borrow<Fact> = need.fact;
        const key = is<Call>(fact) ? fact.open : null;
        if (!is<RequirementKey>(key) || !is<Variable>(program.types.at(need.subject).shape)) {
            return false;
        }
        const role = interfaceOf(program, key.contract);
        if (role === null || !this.structs(role.declaration)) {
            return false;
        }
        if (range.every || !range.memberProved || range.types.count() === 0) {
            return false;
        }
        for (let i: uint32 = 0; i < range.types.count(); i += 1) {
            if (!ownStruct(program, range.types.at(i))) {
                return false;
            }
        }
        return true;
    }

    private structs(contract: DeclarationId): boolean {
        const providers = this.requirements.providers(contract, 0);
        for (let i: uint32 = 0; i < rowCount(providers); i += 1) {
            if (!ownStruct(this.program, rowAt(providers, i).receiver)) {
                return false;
            }
        }
        return true;
    }
}

function equality(fact: Operate): boolean {
    const form = fact.operation;
    return is<Relation>(form) && (form.same(relationEqual) || form.same(relationNotEqual));
}

// The trait Number of the runtime has the arithmetic and the order of SIMD. A conversion is a function for all types.
function operates(program: Program, subject: TypeId, fact: Operate, range: Range): boolean {
    const form = fact.operation;
    return is<Relation | NumericOperator | WrappingOperator>(form) && onlyNumbers(program, subject, range);
}

// Whether the declaration of the parameter admits only numbers. `T extends int32 | int64` lists them apart.
export function onlyNumbers(program: Program, subject: TypeId, range: Range): boolean {
    if (program.types.scalars(subject) !== null) {
        return numbers(program, subject);
    }
    if (range.every || range.types.count() === 0) {
        return false;
    }
    for (let i: uint32 = 0; i < range.types.count(); i += 1) {
        if (!number(program.types.kind(range.types.at(i)))) {
            return false;
        }
    }
    return true;
}

function number(kind: Kind): boolean {
    return numeric(kind) !== null;
}

// The same question without the needs of a body: `T extends Integers`.
export function numbers(program: Program, parameter: TypeId): boolean {
    const choices = program.types.scalars(parameter);
    for (let i: uint32 = 0; choices !== null && i < scalarCount; i += 1) {
        if (choices.at(i) && !number(scalarKind(i))) {
            return false;
        }
    }
    return choices !== null;
}
