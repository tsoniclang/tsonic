// What a declaration asks of its type parameters:
//     where R : struct, KeepsItems<R, K>      where TRows : struct, IRows<TRows, T>      where N : struct, Number<uint>
// A type with an end or a copy needs no bound, since it is asked for them.
import { slotName } from "../../tree/type.js";
import { WrappingOperator } from "@names/declarations/core";
import type { Program } from "@program/rows/program";
import { Requirements } from "@program/targets/needs/carry";
import {
    Call,
    Constant,
    type Fact,
    type Need,
    Operate,
    type Requirement,
    type RequirementId,
    type Subject,
} from "@program/targets/needs/need";
import { NumericOperator } from "@syntax/tokens/operators";
import { Relation } from "@types/domains/operators";
import { TypeId } from "@types/rows/type-rows";
import { scalarName } from "../class.js";
import type { Scopes } from "../scopes.js";
import type { Shapes } from "../size.js";
import { kindAbsence, kindArray, kindUnion } from "@types/domains/domains";
import { AskedOf, itemType, memberNames } from "../typing.js";
import { bounded, operates } from "./answers.js";
import { services, subjectAt } from "./arguments.js";
import { Generics } from "./classes.js";
import { withSignature } from "./members.js";
import { type Head, headField, headNumber, type HeadParameter } from "./heads.js";
import { equality } from "./supplies.js";

const runtime: string = "global::Tsonic.Runtime.";

// The scope is that of the declaration itself.
export function constraints(shapes: Shapes, scopes: mut<Scopes>, head: Head): string {
    let text = "";
    for (const row of head.rows) {
        const bounds = boundsOf(shapes, scopes, row);
        if (bounds.len() !== 0) {
            text += ` where ${row.name} : struct, ${bounds.join(", ")}`;
        }
    }
    return text;
}

function boundsOf(shapes: Shapes, scopes: mut<Scopes>, row: HeadParameter): string[] {
    let result: string[] = [];
    let known = new Set<string>();
    if (!row.written()) {
        return move(result);
    }
    if (row.form === headNumber) {
        result.push(`${runtime}Number<${numberType(shapes, row)}>`);
        return move(result);
    }
    if (row.form === headField) {
        const written = subjectAt(shapes, scopes, row.subject, 0);
        if (shapes.program.types.kind(written.type).same(kindArray)) {
            const item = slotName(
                itemType(shapes, scopes, written.part(shapes.program.types.argument(written.type, 0))),
            );
            result.push(`${runtime}IRows<${row.name}, ${item}>`);
        }
        if (shapes.program.types.kind(written.type).same(kindUnion)) {
            result.push(`${runtime}IVariant<${row.name}>`);
            for (let i: uint32 = 0; i < shapes.program.types.memberCount(written.type); i += 1) {
                const arm = shapes.program.types.member(written.type, i);
                if (!shapes.program.types.kind(arm).same(kindAbsence)) {
                    const item = slotName(itemType(shapes, scopes, written.part(arm)));
                    result.push(`${runtime}IArm<${row.name}, ${item}>`);
                }
            }
        }
        return move(result);
    }
    for (const id of row.requirements) {
        const bound = nativeBound(shapes, scopes, row.name, id);
        if (!bound.isEmpty() && known.insert(bound)) {
            result.push(bound);
        }
    }
    return move(result);
}

// HashItems<K>, TakeItems<R, K, V>
function memberBound(shapes: Shapes, scopes: mut<Scopes>, id: RequirementId): string {
    const generics: borrow<Generics> = shapes.table.generics;
    const requirement: borrow<Requirement> = generics.asked.requirements.at(id);
    const number = generics.asked.members.number(requirement.need);
    if (number === null) {
        throw new Error("A requirement without a member");
    }
    const own = subjectName(shapes, scopes, requirement.subject);
    return memberInterface(shapes, scopes, number, own, requirement.contract);
}

// The interface of a member with the type that answers and the parameters of the contract.
export function memberInterface(
    shapes: Shapes,
    scopes: mut<Scopes>,
    member: uint32,
    own: string,
    contract: Subject | null,
): string {
    const name = shapes.table.generics.asked.members.at(member).name;
    return `${services(name)}Items<${memberArguments(shapes, scopes, member, own, contract)}>`;
}

// The type that answers, and those of the contract.
export function memberArguments(
    shapes: Shapes,
    scopes: mut<Scopes>,
    member: uint32,
    own: string,
    contract: Subject | null,
): string {
    const row = shapes.table.generics.asked.members.at(member);
    let names: string[] = row.types === withSignature ? [] : [own];
    for (const name of memberNames(shapes, scopes, new AskedOf(row.need, contract), 0)) {
        names.push(name);
    }
    return names.join(", ");
}

// The interface that the type itself implements.
function nativeBound(shapes: Shapes, scopes: mut<Scopes>, own: string, id: RequirementId): string {
    const program: borrow<Program> = shapes.program;
    const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
    const requirement: borrow<Requirement> = requirements.at(id);
    const need: borrow<Need> = requirements.need(requirement.need);
    const fact: borrow<Fact> = need.fact;
    const range = requirements.range(requirement.need);
    if (is<Call>(fact)) {
        return bounded(program, need, range) ? memberBound(shapes, scopes, id) : "";
    }
    if (is<Operate>(fact)) {
        return !equality(fact) && operates(program, need.subject, fact, range) ? operatorBound(program, own, fact) : "";
    }
    return is<Constant>(fact) && !fact.identity ? `global::System.Numerics.INumberBase<${own}>` : "";
}

// .NET has an interface for each operator of numbers.
function operatorBound(program: Program, own: string, fact: Operate): string {
    const form = fact.operation;
    const numerics = "global::System.Numerics.";
    if (is<Relation>(form)) {
        return `${numerics}IComparisonOperators<${own}, ${own}, bool>`;
    }
    if (is<NumericOperator>(form)) {
        return `${numerics}${operatorInterface(form.label)}<${own}, ${own}, ${own}>`;
    }
    if (is<WrappingOperator>(form)) {
        return `${numerics}${operatorInterface(form.operator.label)}<${own}, ${own}, ${own}>`;
    }
    return `${numerics}INumberBase<${own}>`;
}

function operatorInterface(label: string): string {
    switch (label) {
        case "Add":
            return "IAdditionOperators";
        case "Subtract":
            return "ISubtractionOperators";
        case "Multiply":
            return "IMultiplyOperators";
        case "Divide":
            return "IDivisionOperators";
        case "Remainder":
            return "IModulusOperators";
        default:
            throw new Error("An operator without an interface of .NET");
    }
}

// The type of a static number: uint for `N extends uint32`, and for the number of a type.
export function numberType(shapes: Shapes, row: HeadParameter): string {
    const program: borrow<Program> = shapes.program;
    return numberOf(program, shapes.table.generics.asked.requirements.terms().term(row.subject));
}

export function numberOf(program: Program, term: TypeId): string {
    const domain = program.types.staticDomain(term);
    return domain === null ? "uint" : (scalarName(program.types.kind(domain)) ?? "uint");
}

function subjectName(shapes: Shapes, scopes: mut<Scopes>, subject: Subject): string {
    const written = subjectAt(shapes, scopes, subject, 0);
    return slotName(itemType(shapes, scopes, written));
}
