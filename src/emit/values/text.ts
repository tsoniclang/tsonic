import type { BodyRows } from "@core/bodies/body";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Join } from "@core/operations/build";
import type { BuiltInTarget, Call } from "@core/operations/call";
import { type Constant, ScalarConstant } from "@core/storage/constant";
import type { OperationId } from "@core/operations/operation";
import type { PlaceId, Taken } from "@core/storage/place";
import { domainBFloat16, domainFloat16, domainFloat32 } from "@names/declarations/standard";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { floating, kindBoolean, kindString, numeric } from "@types/domains/domains";
import { builtAfter, builtAt16, builtByteCount, builtCharacterCount, builtCode, builtCodeAt, builtCompare, builtContains, builtEnd,
    builtEndsWith, builtFind, builtFindLast, builtFromBytes, builtFromCode, type BuiltIn, builtIsEmpty, builtJoin, builtLower, builtNext,
    builtOffset16, builtParse, builtPrevious, builtReplaceAll, builtSlice, builtSplit, builtStart, builtStartsWith, builtToBytes, builtTrim,
    builtUnits, builtUpper, builtWidth } from "@types/builtins/operations";
import type { TypeId } from "@types/rows/type-rows";
import { onlyArm } from "../../layout/union.js";
import { runtimeAfterpart, runtimeCharacterat, runtimeCharacterwidth, runtimeCodeatplace, runtimeComparetexts, runtimeContainstext,
    runtimeCountbytes, runtimeCountcharacters, runtimeDigits, runtimeEndstext, runtimeFindlastplace, runtimeFindplace, runtimeFindplacefrom,
    runtimeJoin, runtimeJointexts, runtimeLowertext, type RuntimeName, runtimeNextplace, runtimeOffset16, runtimeParsenumber, runtimePiece,
    runtimePlace16, runtimePreviousplace, runtimeReplaceevery, runtimeSlicefrom, runtimeSliceto, runtimeSplittext, runtimeStartstext,
    runtimeTextbytes, runtimeTextend, runtimeTextfrombytes, runtimeTextfromcode, runtimeTextof16, runtimeTextof32, runtimeTextof64, runtimeTextstart,
    runtimeTrimtext, runtimeTruth, runtimeUppertext } from "../../runtime/catalog.js";
import { type Expression, Reference } from "../../tree/expression.js";
import { intrinsicString } from "../../tree/intrinsic.js";
import { TextLiteral } from "../../tree/literal.js";
import { Assign } from "../../tree/statement.js";
import { placeValue } from "./place.js";
import { operatorAdd, operatorEqual } from "../../tree/operator.js";
import { applied, runtimeCall, runtimeCall2 } from "../adapters/apply.js";
import { binary, type ExpressionId, integer, invoke, invoke1, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { viewed } from "../adapters/view.js";
import { numberKind, typed } from "./number.js";
import { input, inputType, plainCall, seen } from "../slots/operand.js";
import type { Source } from "../frame/source.js";

// Null for a text. It is the only constant that does not name its type.
function typeOf(source: Source, value: Taken): TypeId | null {
    if (!is<Id<Constant>>(value)) return source.slot(value).type;
    const constant = source.program.rows.constants.at(value);
    return is<ScalarConstant>(constant) ? constant.type : null;
}

// The part as `join` takes it: something that knows how long it is and can write itself.
function part(frame: mut<Frame>, source: Source, value: Taken): ExpressionId {
    const type = typeOf(source, value);
    const kind = type === null ? kindString : source.program.types.kind(type);
    const domain = numeric(kind);
    const given = seen(frame, source, value);
    let shown = domain === null ? given : typed(frame.link, domain, given);
    let name = kind.same(kindBoolean) ? runtimeTruth : runtimePiece;
    if (domain !== null && floating(domain)) {
        const small = domain.same(domainFloat16) || domain.same(domainBFloat16);
        shown = runtimeCall(frame.link, small ? runtimeTextof16 : domain.same(domainFloat32) ? runtimeTextof32 : runtimeTextof64, shown);
    } else if (domain !== null) name = runtimeDigits;
    const binding = frame.link.runtime(name);
    const callee = reference(frame.link.tree, binding);
    return invoke1(frame.link.tree, callee, shown);
}

// join(piece(name), piece(": "), digits(count))
export function join(frame: mut<Frame>, source: Source, operation: Join): ExpressionId {
    let parts = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.parts.count; position += 1) {
        const value = source.code.body.rows.taken.at(source.code.body.rows.pool.at(operation.parts, position));
        parts.append(part(frame, source, value));
    }
    const binding = frame.link.runtime(runtimeJoin);
    const callee = reference(frame.link.tree, binding);
    return invoke(frame.link.tree, callee, parts);
}

// A non-text part has the same spelling here as in an ordinary join.
function suffix(frame: mut<Frame>, source: Source, value: Taken): ExpressionId {
    const type = typeOf(source, value);
    if (type === null || source.program.types.kind(type).same(kindString)) return seen(frame, source, value);
    const piece = part(frame, source, value);
    return runtimeCall(frame.link, runtimeJoin, piece);
}

// Save all computations before the first change, even a failing call in the last part.
export function append(frame: mut<Frame>, source: Source, place: PlaceId, operation: Join): void {
    const rows: borrow<BodyRows> = source.code.body.rows;
    let parts = new IdList<Expression>();
    for (let position: uint32 = 1; position < operation.parts.count; position += 1) {
        const value = rows.taken.at(rows.pool.at(operation.parts, position));
        const text = suffix(frame, source, value);
        if (operation.parts.count === 2 || is<Reference | TextLiteral>(frame.link.tree.expressions.at(text))) parts.append(text);
        else {
            const type = frame.link.plain(intrinsicString);
            parts.append(frame.keep(text, type));
        }
    }
    const target = placeValue(frame, source, place);
    for (let position: uint32 = 0; position < parts.count(); position += 1) {
        const value = binary(frame.link.tree, operatorAdd, target, parts.at(position));
        frame.statement(new Assign(target, value));
    }
}

// countbytes(text) == 0
function isEmpty(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const text = input(frame, source, operation, 0);
    const count = runtimeCall(frame.link, runtimeCountbytes, text);
    const none = integer(frame.link.tree, 0);
    return binary(frame.link.tree, operatorEqual, count, none);
}

// `jointexts(view, between)`, where the list is a `Span` of its texts.
function joinList(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const type = inputType(source, operation, 0);
    const list = input(frame, source, operation, 0);
    const view = viewed(frame.link, type, list);
    const between = input(frame, source, operation, 1);
    return runtimeCall2(frame.link, runtimeJointexts, view, between);
}

// `parsenumber[DType.int32](text)`, with the number type of the result.
function parse(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const text = input(frame, source, operation, 0);
    const result = operation.result;
    if (result === null) throw new Error("Expected a result for a number parsed from text");
    const number = onlyArm(source.program, source.slot(result).type);
    const domain = number === null ? null : numeric(source.program.types.kind(number));
    if (domain === null) throw new Error("Expected a number type");
    const type = frame.link.plain(numberKind(domain));
    return applied(frame.link, runtimeParsenumber, type, text);
}

// The operations that are one call of the runtime with the same inputs.
function runtimeOf(operation: BuiltIn): RuntimeName | null {
    if (operation.same(builtByteCount)) return runtimeCountbytes;
    if (operation.same(builtCharacterCount)) return runtimeCountcharacters;
    if (operation.same(builtCompare)) return runtimeComparetexts;
    if (operation.same(builtContains)) return runtimeContainstext;
    if (operation.same(builtStartsWith)) return runtimeStartstext;
    if (operation.same(builtEndsWith)) return runtimeEndstext;
    if (operation.same(builtSplit)) return runtimeSplittext;
    if (operation.same(builtReplaceAll)) return runtimeReplaceevery;
    if (operation.same(builtUnits)) return runtimeCountbytes;
    if (operation.same(builtTrim)) return runtimeTrimtext;
    if (operation.same(builtUpper)) return runtimeUppertext;
    if (operation.same(builtLower)) return runtimeLowertext;
    if (operation.same(builtToBytes)) return runtimeTextbytes;
    if (operation.same(builtStart)) return runtimeTextstart;
    if (operation.same(builtEnd)) return runtimeTextend;
    if (operation.same(builtFindLast)) return runtimeFindlastplace;
    if (operation.same(builtOffset16)) return runtimeOffset16;
    if (operation.same(builtAt16)) return runtimePlace16;
    if (operation.same(builtAfter)) return runtimeAfterpart;
    if (operation.same(builtNext)) return runtimeNextplace;
    if (operation.same(builtPrevious)) return runtimePreviousplace;
    if (operation.same(builtCode)) return runtimeCodeatplace;
    if (operation.same(builtFromCode)) return runtimeTextfromcode;
    if (operation.same(builtCodeAt)) return runtimeCharacterat;
    return operation.same(builtWidth) ? runtimeCharacterwidth : null;
}

// The operations of a text: positions, parts, searches, replacements, numbers and back.
export function textCall(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, target: BuiltInTarget): ExpressionId {
    const built = target.operation;
    if (built.same(builtParse)) return parse(frame, source, operation);
    const name = runtimeOf(built);
    if (name !== null) return plainCall(frame, source, id, operation, name);
    if (built.same(builtFromBytes)) {
        const type = inputType(source, operation, 0);
        const bytes = input(frame, source, operation, 0);
        const view = viewed(frame.link, type, bytes);
        return runtimeCall(frame.link, runtimeTextfrombytes, view);
    }
    if (built.same(builtIsEmpty)) return isEmpty(frame, source, operation);
    // With a position where the search begins, and with one or two ends of the part.
    if (built.same(builtFind)) return plainCall(frame, source, id, operation, operation.inputs.count === 2 ? runtimeFindplace : runtimeFindplacefrom);
    if (built.same(builtSlice)) return plainCall(frame, source, id, operation, operation.inputs.count === 2 ? runtimeSlicefrom : runtimeSliceto);
    if (built.same(builtJoin)) return joinList(frame, source, operation);
    throw new Error("An operation that does not belong here");
}
