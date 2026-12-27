import type { Shapes } from "../../layout/size.js";
import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import type { Join } from "@core/operations/build";
import type { BuiltInTarget, Call } from "@core/operations/call";
import type { Slot } from "@core/storage/slot";
import type { Program } from "@program/rows/program";
import { plainType, storage } from "../../layout/shape.js";
import { tagged } from "../../layout/union.js";
import { Type } from "../../tree/type.js";
import { kindBFloat16, kindInt8, kindUInt8, kindInt16, kindUInt16, kindInt32, kindUInt32, kindInt64, kindUInt64, kindString } from "@types/domains/domains";
import { type BuiltIn, builtJoin, builtSplit, builtUpper, builtLower, builtParse, builtTrim, builtReplaceAll, builtFromCode, builtFromBytes, builtToBytes, builtStart, builtEnd, builtFind, builtFindLast, builtAfter, builtSlice, builtAt16, builtOffset16,
    builtNext, builtPrevious, builtCode, builtIsEmpty, builtByteCount, builtCharacterCount, builtCompare, builtContains,
    builtStartsWith, builtEndsWith } from "@types/builtins/operations";
import { Literal, Reference, TextCall, TextLiteral } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { whole } from "../slots/operand.js";

function method(built: BuiltIn): string | null {
    if (built.same(builtJoin)) return "Join";
    if (built.same(builtSplit)) return "Split";
    if (built.same(builtUpper)) return "Upper";
    if (built.same(builtLower)) return "Lower";
    if (built.same(builtFromCode)) return "FromCode";
    if (built.same(builtToBytes)) return "ToBytes";
    if (built.same(builtFromBytes)) return "FromBytes";
    if (built.same(builtReplaceAll)) return "ReplaceAll";
    if (built.same(builtTrim)) return "Trim";
    if (built.same(builtStart)) return "Start";
    if (built.same(builtEnd)) return "Finish";
    if (built.same(builtFind)) return "Find";
    if (built.same(builtFindLast)) return "FindLast";
    if (built.same(builtAfter)) return "After";
    if (built.same(builtSlice)) return "Slice";
    if (built.same(builtAt16)) return "At16";
    if (built.same(builtOffset16)) return "Offset16";
    if (built.same(builtNext)) return "Next";
    if (built.same(builtPrevious)) return "Previous";
    if (built.same(builtCode)) return "Code";
    if (built.same(builtIsEmpty)) return "IsEmpty";
    if (built.same(builtByteCount)) return "ByteCount";
    if (built.same(builtCharacterCount)) return "CharacterCount";
    if (built.same(builtCompare)) return "Compare";
    if (built.same(builtContains)) return "Contains";
    if (built.same(builtStartsWith)) return "StartsWith";
    if (built.same(builtEndsWith)) return "EndsWith";
    return null;
}

function parseMethod(program: Program, target: BuiltInTarget): string | null {
    const number = plainType(program.types.kind(target.type));
    if (number === null) return null;
    if (number.keyword === "double") return "ParseDouble";
    if (number.keyword === "float") return "ParseSingle";
    if (number.keyword === "global::System.Half") return "ParseHalf";
    if (number.keyword === "BFloat") return "ParseBFloat";
    return `ParseInteger<${number.keyword}>`;
}

export function textCall(shapes: Shapes, rows: Body, row: Call, target: BuiltInTarget): Assign | null {
    const program: borrow<Program> = shapes.program;
    const built = target.operation;
    const name = built.same(builtParse) ? parseMethod(program, target) : method(built);
    if (name === null) return null;
    let call = new TextCall(name);
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const value = whole(shapes, rows.taken(rows.at(row.inputs, i)));
        if (value === null) return null;
        call.arguments.add(move(value));
    }
    const slot = row.result;
    if (slot === null) return null;
    const result = rows.slot(slot).type;
    if (tagged(program, result)) call.optional = new Type(`T${result.position}`);
    let assign = new Assign(slot.position, move(call));
    assign.install = storage(shapes, result);
    return move(assign);
}

export function joinText(shapes: Shapes, rows: Body, row: Join, skipFirst: boolean): Assign | null {
    const program: borrow<Program> = shapes.program;
    let call = new TextCall("Concat");
    let direct = true;
    for (let i: uint32 = skipFirst ? 1 : 0; i < row.parts.count; i += 1) {
        const part = rows.taken(rows.at(row.parts, i));
        let value = whole(shapes, part);
        if (is<Reference>(value)) {
            if (!is<Id<Slot>>(part)) return null;
            const kind = program.types.kind(rows.slot(part).type);
            value.take = kind.same(kindString);
            if ((kind.same(kindInt8) ||
                kind.same(kindUInt8) ||
                kind.same(kindInt16) ||
                kind.same(kindUInt16) ||
                kind.same(kindInt32) ||
                kind.same(kindUInt32) ||
                kind.same(kindInt64) ||
                kind.same(kindUInt64)) && call.integerAt === null) call.integerAt = call.arguments.count;
            else if (!value.take) direct = false;
            call.brain.add(kind.same(kindBFloat16));
        } else if (is<Literal>(value)) {
            direct = false;
            call.brain.add(value.type.keyword === "BFloat");
        }
        else if (is<TextLiteral>(value)) call.brain.add(false);
        else return null;
        if (call.arguments.count === 0 && i + 1 === row.parts.count &&
            (is<TextLiteral>(value) || (is<Reference>(value) && value.take))) {
            let single = new Assign(row.result.position, move(value));
            single.install = true;
            return move(single);
        }
        call.arguments.add(move(value));
    }
    if (!direct) call.integerAt = null;
    let assign = new Assign(row.result.position, move(call));
    assign.install = true;
    return move(assign);
}
