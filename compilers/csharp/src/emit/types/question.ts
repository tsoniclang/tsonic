// What the written body asks at one of its places, and the parameter of the definition that answers it there.
import { type ExpressionRef, Point } from "@core/bodies/structure";
import { RequirementKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Requirements } from "@program/targets/needs/carry";
import { Call, type ExitSite, type Fact, type NeedId, Site } from "@program/targets/needs/need";
import { oneObject } from "../../layout/generic/answers.js";
import { services } from "../../layout/generic/arguments.js";
import { memberArguments } from "../../layout/generic/bounds.js";
import { type HeadParameter, headInput, headType } from "../../layout/generic/heads.js";
import { Members } from "../../layout/generic/members.js";
import { CallOrigin, type Scopes, Written } from "../../layout/scopes.js";
import type { Shapes, ShapeTable } from "../../layout/size.js";
import { slotName } from "../../layout/spelling.js";
import { itemType, operationPolicy } from "../../layout/typing.js";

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

// KHash, or the type itself if it has the member: default(KHash).Hash(key). Null if C# has a form of its own.
export function answerOf(shapes: Shapes, scopes: Scopes, need: NeedId): borrow<HeadParameter | null, shapes> {
    const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
    const id = requirements.direct(need);
    return id === null ? null : scopes.answering(shapes.table.generics.heads, id);
}

// default(KHash).Hash
export function memberText(shapes: Shapes, scopes: mut<Scopes>, body: SelectedBody, asked: Question): string | null {
    const need = asked.need;
    const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
    const members: borrow<Members> = shapes.table.generics.asked.members;
    const member = members.number(need);
    if (member === null) {
        return null;
    }
    if (requirements.direct(need) === null) {
        const policy = operationPolicy(shapes, scopes, new CallOrigin(body.id, need, asked.site));
        return `default(${policy}).${members.at(member).name}`;
    }
    const fact: borrow<Fact> = requirements.need(need).fact;
    const open = is<Call>(fact) ? fact.open : null;
    if (is<RequirementKey>(open) && oneObject(shapes.program, open, requirements.range(need))) {
        const written = requirements.need(need).subject;
        const own = slotName(itemType(shapes, scopes, new Written(written, 0)));
        const name = members.at(member).name;
        const parameters = memberArguments(shapes, scopes, member, own, open.contract);
        return `${services(name)}Of<${parameters}>.Default.${name}`;
    }
    const row = answerOf(shapes, scopes, need);
    if (row === null) {
        return null;
    }
    // C# has operators for a parameter that only stands for numbers.
    if (row.form === headType && !is<Call>(requirements.need(need).fact)) {
        return null;
    }
    return `default(${row.name}).${members.at(member).name}`;
}

// default(N).Value, or the input n of a function whose calls of itself compute ever new numbers.
export function numberText(shapes: Shapes, scopes: mut<Scopes>, body: SelectedBody, asked: Question): string {
    const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
    if (requirements.direct(asked.need) === null) {
        return `default(${operationPolicy(shapes, scopes, new CallOrigin(body.id, asked.need, asked.site))}).Value`;
    }
    const row = answerOf(shapes, scopes, asked.need);
    if (row === null) {
        throw new Error("A number without its parameter");
    }
    return row.form === headInput ? row.name : `default(${row.name}).Value`;
}

// Where shared notes the needs of an expression that is neither a call nor an operation with a point of its own.
export function pointOf(body: SelectedBody, id: ExpressionRef): Point {
    const row = body.expression(id);
    return rowCount(row.events) === 0 ? new Point(id, 0) : rowAt(row.events, 0).point;
}
