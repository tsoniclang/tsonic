// What the written body asks at one of its places, and the parameter of the definition that answers it there.
import { type ExpressionRef, Point } from "@core/bodies/structure";
import { OverloadKey, RequirementKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";
import { TypeId } from "@types/rows/type-rows";
import type { Requirements } from "@program/targets/needs/carry";
import { Call, type ExitSite, type Fact, type NeedId, Operate, Site, type Subject } from "@program/targets/needs/need";
import { bounded } from "../../layout/generic/answers.js";
import { services } from "../../layout/generic/arguments.js";
import { memberArguments } from "../../layout/generic/bounds.js";
import { type HeadParameter, headInput, headLength } from "../../layout/generic/heads.js";
import { Members, withSecond } from "../../layout/generic/members.js";
import { equality } from "../../layout/generic/supplies.js";
import { CallOrigin, type Scopes, Written } from "../../layout/scopes.js";
import type { Shapes, ShapeTable } from "../../layout/size.js";
import { slotName, type Type } from "../../tree/type.js";
import { computedNumber, itemType } from "../../layout/typing.js";

export class Question {
    readonly need: NeedId;
    readonly site: Site;

    constructor(need: NeedId, site: Site) {
        this.need = need;
        this.site = site;
    }
}

// Null where the types of the place are closed.
export function questionAt(
    shapes: Shapes,
    body: SelectedBody,
    at: Point | ExitSite,
    wanted: (fact: Fact) => boolean,
): Question | null {
    const table: borrow<ShapeTable> = shapes.table;
    const own = table.routines.owner(body.number);
    if (own === null) {
        return null;
    }
    const requirements: borrow<Requirements> = table.generics.asked.requirements;
    const site = new Site(table.routines.path(body.number), at);
    const rows = requirements.declared().here(own, site);
    for (let i: uint32 = 0; i < rows.count(); i += 1) {
        const id = rows.at(i);
        if (wanted(requirements.need(id).fact)) {
            return new Question(id, site);
        }
    }
    return null;
}

// N, or the input n. Null if the definition has no parameter for the need.
export function answerOf(shapes: Shapes, scopes: Scopes, need: NeedId): borrow<HeadParameter | null, shapes> {
    const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
    const id = requirements.direct(need);
    return id === null ? null : scopes.answering(shapes.table.generics.heads, id);
}

// How a body asks a type: default(R).Keeps, or CompilerServices.Hash with the arguments K.
export class MemberText {
    readonly name: string;
    readonly types: string;

    constructor(name: string, types: string) {
        this.name = name;
        this.types = types;
    }

    // With the arguments of the member itself: default(R).Map<U>, CompilerServices.Map<R, K, U>.
    with(own: string): string {
        const types = this.types.isEmpty() || own.isEmpty() ? this.types + own : `${this.types}, ${own}`;
        return types.isEmpty() ? this.name : `${this.name}<${types}>`;
    }
}

// Null if C# has an operator or a property for the question.
export function memberText(
    shapes: Shapes,
    scopes: mut<Scopes>,
    body: SelectedBody,
    asked: Question,
): MemberText | null {
    const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
    const members: borrow<Members> = shapes.table.generics.asked.members;
    const need = requirements.need(asked.need);
    const fact: borrow<Fact> = need.fact;
    const member = members.number(asked.need);
    if (member === null) {
        return is<Operate>(fact) && equality(fact)
            ? new MemberText("global::Tsonic.Runtime.Ask.Same", slotName(subjectType(shapes, scopes, need.subject)))
            : null;
    }
    const name = members.at(member).name;
    const own = slotName(subjectType(shapes, scopes, need.subject));
    if (bounded(shapes.program, need, requirements.range(asked.need))) {
        return new MemberText(`default(${own}).${name}`, "");
    }
    let contract: Subject | null = null;
    if (is<Call>(fact)) {
        const open = fact.open;
        contract = is<RequirementKey>(open) ? open.contract : is<OverloadKey>(open) ? open.signature : null;
    } else if (is<Operate>(fact) && members.at(member).types === withSecond) {
        const form = fact.operation;
        contract = is<TypeId>(form) ? form : fact.second;
    }
    return new MemberText(services(name), memberArguments(shapes, scopes, member, own, contract));
}

function subjectType(shapes: Shapes, scopes: mut<Scopes>, subject: TypeId): Type {
    return itemType(shapes, scopes, new Written(subject, 0));
}

// default(N).Value, or the input n of a function whose calls of itself compute ever new numbers.
export function numberText(shapes: Shapes, scopes: mut<Scopes>, body: SelectedBody, asked: Question): string {
    const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
    if (requirements.direct(asked.need) === null) {
        return `default(${computedNumber(shapes, scopes, new CallOrigin(body.id, asked.need, asked.site))}).Value`;
    }
    const text = parameterNumber(shapes, scopes, asked.need);
    if (text === null) {
        throw new Error("A number without its parameter");
    }
    return text;
}

// The number of a parameter in the definition that is written. Null if that has no such parameter.
export function parameterNumber(shapes: Shapes, scopes: mut<Scopes>, need: NeedId): string | null {
    const row = answerOf(shapes, scopes, need);
    if (row === null) {
        return null;
    }
    if (row.form === headLength) {
        return row.storage + ".Length";
    }
    return row.form === headInput ? row.name : `default(${row.name}).Value`;
}

// Where shared notes the needs of an expression that is neither a call nor an operation with a point of its own.
export function pointOf(body: SelectedBody, id: ExpressionRef): Point {
    const row = body.expression(id);
    return rowCount(row.events) === 0 ? new Point(id, 0) : rowAt(row.events, 0).point;
}
