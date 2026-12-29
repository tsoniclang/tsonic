import type { Body } from "@core/bodies/body";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Join } from "@core/operations/build";
import { type Constant, ScalarConstant } from "@core/storage/constant";
import type { PlaceId, Taken } from "@core/storage/place";
import { domainBFloat16, domainFloat16, domainFloat32 } from "@names/declarations/standard";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { floating, kindBoolean, kindString, numeric } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeTextof16, runtimeTextof32, runtimeTextof64 } from "../../runtime/catalog.js";
import { Choice, type Expression, Reference } from "../../tree/expression.js";
import { intrinsicString } from "../../tree/intrinsic.js";
import { TextLiteral } from "../../tree/literal.js";
import { Assign } from "../../tree/statement.js";
import { placeValue } from "./place.js";
import { operatorAdd } from "../../tree/operator.js";
import { runtimeCall } from "../adapters/apply.js";
import { binary, type ExpressionId, invoke, invoke1, text, typeValue } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { typed } from "./number.js";
import { input, seen, variableOf } from "../slots/operand.js";
import type { Source } from "../frame/source.js";

// Null for a text. It is the only constant that does not name its type.
function typeOf(source: Source, value: Taken): TypeId | null {
    if (!is<Id<Constant>>(value)) {
        return source.slot(value).type;
    }
    const constant = source.program.value(value);
    return is<ScalarConstant>(constant) ? constant.type : null;
}

// Lowering §25. Writable integers retain their original width. Native boolean and float spelling differs.
function part(frame: mut<Frame>, source: Source, value: Taken): ExpressionId {
    const type = typeOf(source, value);
    const kind = type === null ? kindString : source.program.types.kind(type);
    const given = seen(frame, source, value);
    if (kind.same(kindBoolean)) {
        const yes = text(frame.link.tree, "true");
        const no = text(frame.link.tree, "false");
        return frame.link.tree.expressions.add(new Choice(given, yes, no));
    }
    const domain = numeric(kind);
    if (domain === null) {
        return given;
    }
    const shown = typed(frame.link, domain, given);
    if (!floating(domain)) {
        return shown;
    }
    const small = domain.same(domainFloat16) || domain.same(domainBFloat16);
    return runtimeCall(
        frame.link,
        small ? runtimeTextof16 : domain.same(domainFloat32) ? runtimeTextof32 : runtimeTextof64,
        shown,
    );
}

function constructorOfString(frame: mut<Frame>): ExpressionId {
    const type = frame.link.plain(intrinsicString);
    return typeValue(frame.link.tree, type);
}

export function join(frame: mut<Frame>, source: Source, operation: Join): ExpressionId {
    let parts = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.parts.count; position += 1) {
        const value = source.code.body.taken(source.code.body.at(operation.parts, position));
        parts.append(part(frame, source, value));
    }
    const callee = constructorOfString(frame);
    return invoke(frame.link.tree, callee, parts);
}

// A non-text part has the same spelling here as in an ordinary join.
function suffix(frame: mut<Frame>, source: Source, value: Taken): ExpressionId {
    const type = typeOf(source, value);
    if (type === null || source.program.types.kind(type).same(kindString)) {
        return seen(frame, source, value);
    }
    const shown = part(frame, source, value);
    const callee = constructorOfString(frame);
    return invoke1(frame.link.tree, callee, shown);
}

// Save all computations before the first change, even a failing call in the last part.
export function append(frame: mut<Frame>, source: Source, place: PlaceId, operation: Join): void {
    const rows: borrow<Body> = source.code.body;
    const target = placeValue(frame, source, place);
    const base = variableOf(frame, target);
    let parts = new IdList<Expression>();
    for (let position: uint32 = 1; position < operation.parts.count; position += 1) {
        const value = rows.taken(rows.at(operation.parts, position));
        const text = suffix(frame, source, value);
        const input = variableOf(frame, text);
        const same = input !== null && base !== null && input.same(base);
        if (
            !same &&
            (operation.parts.count === 2 || is<Reference | TextLiteral>(frame.link.tree.expressions.at(text)))
        ) {
            parts.append(text);
        } else {
            const type = frame.link.plain(intrinsicString);
            parts.append(frame.keep(text, type));
        }
    }
    for (let position: uint32 = 0; position < parts.count(); position += 1) {
        const value = binary(frame.link.tree, operatorAdd, target, parts.at(position));
        frame.statement(new Assign(target, value));
    }
}
