import type { Body } from "@core/bodies/body";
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
import { builtAfter, builtAt8, builtAt16, builtByteCount, builtCharacterCount, builtCharCode, builtCode, builtCode8, builtCode16, builtCompare, builtContains, builtEnd,
    builtEndsWith, builtFind, builtFindLast, builtFromBytes, builtFromCode, type BuiltIn, builtIsEmpty, builtJoin, builtLower, builtNext,
    builtOffset8, builtOffset16, builtParse, builtPrevious, builtReplaceAll, builtSlice, builtSplit, builtStart, builtStartsWith, builtToBytes, builtTrim,
    builtUpper } from "@types/builtins/operations";
import type { TypeId } from "@types/rows/type-rows";
import { onlyArm } from "../../layout/union.js";
import { runtimeAfterpart, runtimeCodeatplace, runtimeComparetexts, runtimeConversion, runtimeContainstext,
    runtimeCountbytes, runtimeCountcharacters, runtimeEndstext, runtimeFindlastplace, runtimeFindplace, runtimeFindplacefrom,
    runtimeJointexts, runtimeLowertext, type RuntimeName, runtimeNextplace, runtimeOffset16, runtimeParsenumber,
    runtimePlace16, runtimePreviousplace, runtimeReplaceevery, runtimeSplittext, runtimeStartstext,
    runtimeTextbytes, runtimeTextend, runtimeTextfromcode, runtimeTextof16, runtimeTextof32, runtimeTextof64, runtimeTextstart,
    runtimeTrimtext, runtimeUppertext } from "../../runtime/catalog.js";
import { Choice, type Expression, Reference } from "../../tree/expression.js";
import { intrinsicString, intrinsicUInt8, intrinsicUInt16, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { TextLiteral } from "../../tree/literal.js";
import { Assign, If, Raise, type Statement } from "../../tree/statement.js";
import { placeValue } from "./place.js";
import { operatorAdd, operatorEqual, operatorGreater } from "../../tree/operator.js";
import { applied, runtimeCall, runtimeCall2 } from "../adapters/apply.js";
import { binary, type ExpressionId, integer, invoke, invoke1, text, typeValue } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { viewed } from "../adapters/view.js";
import { bytePosition, decode, range } from "./text-range.js";
import { numberKind } from "../../layout/shape.js";
import { typed } from "./number.js";
import { input, inputType, plainCall, seen, variableOf } from "../slots/operand.js";
import type { Source } from "../frame/source.js";

// Null for a text. It is the only constant that does not name its type.
function typeOf(source: Source, value: Taken): TypeId | null {
    if (!is<Id<Constant>>(value)) return source.slot(value).type;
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
    if (domain === null) return given;
    const shown = typed(frame.link, domain, given);
    if (!floating(domain)) return shown;
    const small = domain.same(domainFloat16) || domain.same(domainBFloat16);
    return runtimeCall(frame.link, small ? runtimeTextof16 : domain.same(domainFloat32) ? runtimeTextof32 : runtimeTextof64, shown);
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
    if (type === null || source.program.types.kind(type).same(kindString)) return seen(frame, source, value);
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
        if (!same && (operation.parts.count === 2 || is<Reference | TextLiteral>(frame.link.tree.expressions.at(text)))) parts.append(text);
        else {
            const type = frame.link.plain(intrinsicString);
            parts.append(frame.keep(text, type));
        }
    }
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
    return null;
}

// The operations of a text: positions, parts, searches, replacements, numbers and back.
// LLD 7 §8. Check the full code before narrowing. The failure is at the property read.
export function codeUnit(frame: mut<Frame>, source: Source, id: OperationId, first: ExpressionId, byte: boolean): ExpressionId {
    const scalar = frame.link.plain(intrinsicUInt32);
    const code = frame.keep(first, scalar);
    const limit = integer(frame.link.tree, byte ? 127 : 65535);
    const outside = binary(frame.link.tree, operatorGreater, code, limit);
    const site = frame.link.place(source.code.body.row(id).origin);
    const failure = runtimeCall(frame.link, runtimeConversion, site);
    let body = new IdList<Statement>();
    body.append(frame.link.tree.addStatement(new Raise(failure)));
    const block = frame.link.tree.block(body);
    frame.statement(new If(outside, block, null));
    const type = frame.link.plain(byte ? intrinsicUInt8 : intrinsicUInt16);
    const make = typeValue(frame.link.tree, type);
    return invoke1(frame.link.tree, make, code);
}

export function textCall(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, target: BuiltInTarget): ExpressionId {
    const built = target.operation;
    if (built.same(builtCharCode)) return input(frame, source, operation, 0);
    if (built.same(builtCode8) || built.same(builtCode16)) {
        const value = input(frame, source, operation, 0);
        return codeUnit(frame, source, id, value, built.same(builtCode8));
    }
    if (built.same(builtAt8) || built.same(builtOffset8)) return bytePosition(frame, source, operation, id, built.same(builtOffset8));
    if (built.same(builtParse)) return parse(frame, source, operation);
    const name = runtimeOf(built);
    if (name !== null) return plainCall(frame, source, id, operation, name);
    if (built.same(builtFromBytes)) {
        const type = inputType(source, operation, 0);
        const bytes = input(frame, source, operation, 0);
        const view = viewed(frame.link, type, bytes);
        return decode(frame.link, view);
    }
    if (built.same(builtIsEmpty)) return isEmpty(frame, source, operation);
    // With a position where the search begins, and with one or two ends of the part.
    if (built.same(builtFind)) return plainCall(frame, source, id, operation, operation.inputs.count === 2 ? runtimeFindplace : runtimeFindplacefrom);
    if (built.same(builtSlice)) return range(frame, source, operation, id);
    if (built.same(builtJoin)) return joinList(frame, source, operation);
    throw new Error("An operation that does not belong here");
}
