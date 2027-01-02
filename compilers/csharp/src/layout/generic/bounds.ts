// What a declaration asks of its type parameters:
//     where KItems : struct, Items<K> where KHash : struct, HashItems<K> where R : struct, Rule<R, K, V>
// A native answer bounds the type itself, and every other one bounds the parameter that holds the answer.
import { RequirementKey } from "@core/storage/key";
import { WrappingOperator } from "@names/declarations/core";
import type { Program } from "@program/rows/program";
import { Requirements } from "@program/targets/needs/carry";
import {
    Call,
    Constant,
    Copy,
    End,
    type Fact,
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
import { AskedOf, itemType, memberNames } from "../typing.js";
import { slotName } from "../spelling.js";
import { ownStructs, staticTypes } from "./answers.js";
import { services, subjectAt } from "./arguments.js";
import { Generics } from "./classes.js";
import { withSignature } from "./members.js";
import { type Head, headField, headInput, headMember, headNumber, type HeadParameter, headStorage } from "./heads.js";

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
    if (row.form === headField || row.form === headInput) {
        return move(result);
    }
    const generics: borrow<Generics> = shapes.table.generics;
    if (row.form === headNumber) {
        result.push(`${runtime}Number<${numberType(shapes, row)}>`);
        return move(result);
    }
    if (row.form === headStorage) {
        const written = subjectAt(shapes, scopes, row.subject, 0);
        const item = itemType(shapes, scopes, written);
        const name = slotName(item);
        result.push(
            item.fixedRows
                ? `${runtime}FixedItems<${item.viewItem}, ${name}>`
                : item.atomicWord
                  ? `${runtime}AtomicWord<${item.viewItem}>`
                  : `${runtime}Items<${name}>`,
        );
        return move(result);
    }
    for (const id of row.requirements) {
        const requirement: borrow<Requirement> = generics.asked.requirements.at(id);
        const bound =
            row.form === headMember
                ? memberBound(shapes, scopes, id)
                : nativeBound(shapes, scopes, row.name, requirement);
        if (!bound.isEmpty() && known.insert(bound)) {
            result.push(bound);
        }
    }
    return move(result);
}

// HashItems<K>, TakeItems<R, K, V>
export function memberBound(shapes: Shapes, scopes: mut<Scopes>, id: RequirementId): string {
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
    const row = shapes.table.generics.asked.members.at(member);
    let names: string[] = row.types === withSignature ? [] : [own];
    for (const name of memberNames(shapes, scopes, new AskedOf(row.need, contract), 0)) {
        names.push(name);
    }
    return `${services(row.name)}Items<${names.join(", ")}>`;
}

// The interface that the type itself implements.
function nativeBound(shapes: Shapes, scopes: mut<Scopes>, own: string, requirement: Requirement): string {
    const program: borrow<Program> = shapes.program;
    const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
    const fact: borrow<Fact> = requirements.need(requirement.need).fact;
    const range = requirements.range(requirement.need);
    if (is<Call>(fact)) {
        const open = fact.open;
        // A static object for each type needs no bound.
        if (!is<RequirementKey>(open) || staticTypes(program, range) || !ownStructs(program, range)) {
            return "";
        }
        let names: string[] = [own];
        for (const name of memberNames(shapes, scopes, new AskedOf(requirement.need, requirement.contract), 0)) {
            names.push(name);
        }
        return `${services(program.name(program.types.nominalOwner(open.contract)))}<${names.join(", ")}>`;
    }
    if (is<Operate>(fact)) {
        return operatorBound(program, own, fact);
    }
    if (is<Constant>(fact)) {
        return `global::System.Numerics.INumberBase<${own}>`;
    }
    return is<Copy | End>(fact) && ownStructs(program, range) ? `${runtime}StoredValue<${own}>` : "";
}

// .NET has an interface for each operator of numbers.
function operatorBound(program: Program, own: string, fact: Operate): string {
    const form = fact.operation;
    const numerics = "global::System.Numerics.";
    if (is<Relation>(form)) {
        const equal = form.label === "equal" || form.label === "not equal";
        return `${numerics}${equal ? "IEqualityOperators" : "IComparisonOperators"}<${own}, ${own}, bool>`;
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
