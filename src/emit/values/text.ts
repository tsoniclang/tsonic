import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Join } from "@core/operations/build";
import type { BuiltInTarget } from "@core/operations/call";
import { type Constant, ScalarConstant } from "@core/storage/constant";
import type { OperationId } from "@core/operations/operation";
import type { Taken } from "@core/storage/place";
import { domainFloat16, domainBFloat16, domainFloat32 } from "@names/declarations/standard";
import { floating } from "@types/domains/domains";
import { type BuiltIn, builtAfter, builtAt8, builtAt16, builtByteCount, builtCharacterCount,
    builtCharCode, builtCode, builtCode8, builtCode16, builtCompare, builtContains,
    builtEnd, builtEndsWith, builtFind, builtFindLast, builtFromBytes, builtFromCode, builtIsEmpty, builtJoin, builtLower, builtNext,
    builtOffset8, builtOffset16, builtParse, builtPrevious, builtReplaceAll, builtSlice, builtSplit, builtStart, builtStartsWith, builtToBytes, builtTrim,
    builtUpper } from "@types/builtins/operations";
import type { TypeId } from "@types/rows/type-rows";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { scalarAt, unitLength } from "@platform/strings";
import { formString, NumberShape, SliceShape, wide } from "../../layout/model/shape.js";
import { type RuntimeFunction, runtimeAfterText, runtimeByteOffset, runtimeCodeAt, runtimeCompareText, runtimeConversion, runtimeCountBytes, runtimeCountCharacters,
    runtimeDecodeText, runtimeEncodeText, runtimeEndOf, runtimeFindLast, runtimeFindText, runtimeJoinPart, runtimeNextPlace, runtimePlaceAt, runtimePlaceAtByte, runtimePlaceIn,
    runtimeReadHalf, runtimeReadBFloat, runtimeShowHalf, runtimeShowBFloat,
    runtimePreviousPlace, runtimeReadDouble, runtimeReadInteger, runtimeReadSingle, runtimeReadWide, runtimeReplaceText, runtimeShowDouble, runtimeShowSingle,
    runtimeSliceText, runtimeSplitText, runtimeStartOf, runtimeTextOfCode, runtimeTrimText } from "../../runtime/catalog.js";
import { assign } from "../slots/result.js";
import { Choice, type Expression } from "../../tree/expression.js";
import { TextLiteral } from "../../tree/literal.js";
import { operatorAdd, operatorEqual, operatorGreater } from "../../tree/operator.js";
import type { Tree } from "../../tree/tree.js";
import { binary, type ExpressionId, integer, invoke, invokeMember, member, text } from "../frame/expression.js";
import type { FaultSite, Frame } from "../frame/frame.js";
import { appendLimits } from "./number.js";
import { incoming } from "./place.js";
import { faultSite, type Source } from "../frame/source.js";

// Whether the operation uses an input more than once.
export function reusesText(operation: BuiltIn): boolean {
    return operation.same(builtFind) || operation.same(builtSlice);
}

// The method of a JavaScript string that does the same, or null.
function sameMethod(operation: BuiltIn): string | null {
    if (operation.same(builtUpper)) return "toUpperCase";
    if (operation.same(builtLower)) return "toLowerCase";
    if (operation.same(builtContains)) return "includes";
    if (operation.same(builtStartsWith)) return "startsWith";
    if (operation.same(builtEndsWith)) return "endsWith";
    return null;
}

// The runtime function that takes the same inputs and cannot fail, or null.
function sameFunction(operation: BuiltIn): RuntimeFunction | null {
    if (operation.same(builtByteCount)) return runtimeCountBytes;
    if (operation.same(builtCharacterCount)) return runtimeCountCharacters;
    if (operation.same(builtCompare)) return runtimeCompareText;
    if (operation.same(builtFromBytes)) return runtimeDecodeText;
    if (operation.same(builtTrim)) return runtimeTrimText;
    if (operation.same(builtToBytes)) return runtimeEncodeText;
    if (operation.same(builtStart)) return runtimeStartOf;
    if (operation.same(builtEnd)) return runtimeEndOf;
    if (operation.same(builtFindLast)) return runtimeFindLast;
    if (operation.same(builtAt8)) return runtimePlaceAtByte;
    if (operation.same(builtAt16)) return runtimePlaceAt;
    if (operation.same(builtAfter)) return runtimeAfterText;
    if (operation.same(builtNext)) return runtimeNextPlace;
    if (operation.same(builtPrevious)) return runtimePreviousPlace;
    if (operation.same(builtCode)) return runtimeCodeAt;
    return operation.same(builtFromCode) ? runtimeTextOfCode : null;
}

function method(tree: mut<Tree>, name: string, inputs: IdList<Expression>): ExpressionId {
    const callee = member(tree, inputs.at(0), name);
    let others = new IdList<Expression>();
    for (let position: uint32 = 1; position < inputs.count(); position += 1) others.append(inputs.at(position));
    return invoke(tree, callee, others);
}

// placeIn(text, position, …): the number of a position in this text.
export function placeIn(frame: mut<Frame>, value: ExpressionId, position: ExpressionId, site: FaultSite): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(value);
    inputs.append(position);
    frame.locate(inputs, site);
    return frame.link.invoke(runtimePlaceIn, inputs);
}

// Whether it is a text that is known and not empty.
function separates(tree: Tree, value: ExpressionId): boolean {
    const row = tree.expressions.at(value);
    return is<TextLiteral>(row) && row.value !== "";
}

function split(frame: mut<Frame>, inputs: IdList<Expression>, site: FaultSite): ExpressionId {
    if (separates(frame.link.tree, inputs.at(1))) return method(frame.link.tree, "split", inputs);
    let all = new IdList<Expression>();
    all.append(inputs.at(0));
    all.append(inputs.at(1));
    frame.locate(all, site);
    return frame.link.invoke(runtimeSplitText, all);
}

// Whether `replaceAll` puts the text in as it is. A dollar sign has a meaning there.
function literal(value: string): boolean {
    for (let position: uint32 = 0; position < unitLength(value); position += 1) {
        const scalar = scalarAt(value, position);
        if (scalar !== null && scalar === 0x24) return false;
    }
    return true;
}

function replaced(frame: mut<Frame>, inputs: IdList<Expression>, site: FaultSite): ExpressionId {
    const other = frame.link.tree.expressions.at(inputs.at(2));
    if (separates(frame.link.tree, inputs.at(1)) && is<TextLiteral>(other) && literal(other.value)) {
        return method(frame.link.tree, "replaceAll", inputs);
    }
    let all = new IdList<Expression>();
    all.append(inputs.at(0));
    all.append(inputs.at(1));
    all.append(inputs.at(2));
    frame.locate(all, site);
    return frame.link.invoke(runtimeReplaceText, all);
}

function find(frame: mut<Frame>, inputs: IdList<Expression>, site: FaultSite): ExpressionId {
    const from = inputs.count() === 3 ? placeIn(frame, inputs.at(0), inputs.at(2), site) : integer(frame.link.tree, 0);
    let all = new IdList<Expression>();
    all.append(inputs.at(0));
    all.append(inputs.at(1));
    all.append(from);
    return frame.link.invoke(runtimeFindText, all);
}

// Both positions are checked before their order.
function slice(frame: mut<Frame>, inputs: IdList<Expression>, site: FaultSite): ExpressionId {
    const value = inputs.at(0);
    const from = placeIn(frame, value, inputs.at(1), site);
    let all = new IdList<Expression>();
    all.append(value);
    all.append(from);
    if (inputs.count() === 2) return method(frame.link.tree, "slice", all);
    all.append(placeIn(frame, value, inputs.at(2), site));
    frame.locate(all, site);
    return frame.link.invoke(runtimeSliceText, all);
}

function join(frame: mut<Frame>, source: Source, type: TypeId, inputs: IdList<Expression>): ExpressionId {
    if (is<SliceShape>(source.layout.shapes.at(type))) return frame.link.invoke(runtimeJoinPart, inputs);
    return method(frame.link.tree, "join", inputs);
}

function parse(frame: mut<Frame>, source: Source, type: TypeId, value: ExpressionId): ExpressionId {
    const shape = source.layout.shapes.at(type);
    if (!is<NumberShape>(shape)) throw new Error("Expected a number type");
    const domain = shape.domain;
    if (domain.same(domainFloat16)) return frame.link.invoke1(runtimeReadHalf, value);
    if (domain.same(domainBFloat16)) return frame.link.invoke1(runtimeReadBFloat, value);
    if (floating(domain)) return frame.link.invoke1(domain.same(domainFloat32) ? runtimeReadSingle : runtimeReadDouble, value);
    let inputs = new IdList<Expression>();
    inputs.append(value);
    appendLimits(frame.link.tree, domain, inputs);
    return frame.link.invoke(wide(domain) ? runtimeReadWide : runtimeReadInteger, inputs);
}

// The char is the code point itself. Advance before a continue can leave the round.
export function character(frame: mut<Frame>, source: ExpressionId, index: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(index);
    const read = invokeMember(frame.link.tree, source, "codePointAt", inputs);
    const code = frame.keep(read, "code");
    const limit = integer(frame.link.tree, 65535);
    const wide = binary(frame.link.tree, operatorGreater, code, limit);
    const two = integer(frame.link.tree, 2);
    const one = integer(frame.link.tree, 1);
    const width = frame.link.tree.expressions.add(new Choice(wide, two, one));
    const next = binary(frame.link.tree, operatorAdd, index, width);
    assign(frame, index, next);
    return code;
}

function codeUnit(frame: mut<Frame>, input: ExpressionId, limit: uint32, site: FaultSite): ExpressionId {
    const value = frame.keep(input, "code");
    const last = integer(frame.link.tree, limit);
    const outside = binary(frame.link.tree, operatorGreater, value, last);
    frame.fault(outside, runtimeConversion, site);
    return value;
}

// The call of an operation of a text, character or position. The type of `target` is the number type of `parse`.
export function textCall(frame: mut<Frame>, source: Source, id: OperationId, target: BuiltInTarget, inputs: IdList<Expression>): ExpressionId {
    const operation: BuiltIn = target.operation;
    if (source.entire(id)) {
        if (operation.same(builtStart)) return integer(frame.link.tree, 0);
        if (operation.same(builtEnd)) return member(frame.link.tree, inputs.at(0), "length");
        return inputs.at(0);
    }
    if (source.presence(id)) {
        if (inputs.count() === 2) return method(frame.link.tree, "includes", inputs);
        const from = placeIn(frame, inputs.at(0), inputs.at(2), faultSite(source, id, "Find"));
        let all = new IdList<Expression>();
        all.append(inputs.at(0));
        all.append(inputs.at(1));
        all.append(from);
        return method(frame.link.tree, "includes", all);
    }
    const name = sameMethod(operation);
    if (name !== null) return method(frame.link.tree, name, inputs);
    const needed = sameFunction(operation);
    if (needed !== null) return frame.link.invoke(needed, inputs);
    const first = inputs.at(0);
    if (operation.same(builtCharCode)) return first;
    if (operation.same(builtCode8)) return codeUnit(frame, first, 127, faultSite(source, id, "code8"));
    if (operation.same(builtCode16)) return codeUnit(frame, first, 65535, faultSite(source, id, "code16"));
    if (operation.same(builtParse)) return parse(frame, source, target.type, first);
    if (operation.same(builtJoin)) return join(frame, source, target.type, inputs);
    if (operation.same(builtIsEmpty)) {
        const empty = text(frame.link.tree, "");
        return binary(frame.link.tree, operatorEqual, first, empty);
    }
    if (operation.same(builtSplit)) return split(frame, inputs, faultSite(source, id, "Split"));
    if (operation.same(builtReplaceAll)) return replaced(frame, inputs, faultSite(source, id, "Replace"));
    if (operation.same(builtFind)) return find(frame, inputs, faultSite(source, id, "Find"));
    if (operation.same(builtSlice)) return slice(frame, inputs, faultSite(source, id, "Slice"));
    if (operation.same(builtOffset8)) {
        let args = new IdList<Expression>();
        args.append(first);
        args.append(inputs.at(1));
        frame.locate(args, faultSite(source, id, "Offset"));
        return frame.link.invoke(runtimeByteOffset, args);
    }
    if (!operation.same(builtOffset16)) throw new Error("Unknown operation of a text");
    return placeIn(frame, first, inputs.at(1), faultSite(source, id, "Offset"));
}

// The type of a part, or null for a text that is a constant.
function partType(source: Source, value: Taken): TypeId | null {
    if (!is<Id<Constant>>(value)) return source.slot(value).type;
    const constant = source.program.value(value);
    return is<ScalarConstant>(constant) ? constant.type : null;
}

// The runtime function that writes a part, or null if `+` writes it as the language does.
function shown(source: Source, type: TypeId | null): RuntimeFunction | null {
    const shape = type === null ? null : source.layout.shapes.at(type);
    if (!is<NumberShape>(shape) || !floating(shape.domain)) return null;
    if (shape.domain.same(domainFloat16)) return runtimeShowHalf;
    if (shape.domain.same(domainBFloat16)) return runtimeShowBFloat;
    return shape.domain.same(domainFloat32) ? runtimeShowSingle : runtimeShowDouble;
}

// a + b + c. It begins with a text, because `+` would add two numbers.
export function joined(frame: mut<Frame>, source: Source, operation: Join): ExpressionId {
    let parts = new IdList<Expression>();
    let texts = false;
    for (let position: uint32 = 0; position < operation.parts.count; position += 1) {
        const value = source.code.body.taken(source.code.body.at(operation.parts, position));
        const type = partType(source, value);
        const show = shown(source, type);
        const given = incoming(frame, source, value, false).value;
        parts.append(show === null ? given : frame.link.invoke1(show, given));
        if (position < 2 && (type === null || show !== null || source.layout.shapes.form(type).same(formString))) texts = true;
    }
    let result = texts ? parts.at(0) : text(frame.link.tree, "");
    for (let position: uint32 = texts ? 1 : 0; position < parts.count(); position += 1) {
        result = binary(frame.link.tree, operatorAdd, result, parts.at(position));
    }
    return result;
}
