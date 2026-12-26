import { Id } from "@base/identity/id";
import type { BodyRows } from "@core/bodies/body";
import type { Join } from "@core/operations/build";
import type { Call } from "@core/operations/call";
import type { Slot } from "@core/storage/slot";
import type { Program } from "@program/rows/program";
import { kindString } from "@types/domains/domains";
import { type BuiltIn, builtIsEmpty, builtByteCount, builtCharacterCount, builtCompare, builtContains,
    builtStartsWith, builtEndsWith, builtCodeAt, builtUnits, builtWidth } from "@types/builtins/operations";
import { Reference, TextCall, TextLiteral } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { whole } from "../slots/operand.js";

function method(built: BuiltIn): string | null {
    if (built.same(builtIsEmpty)) return "IsEmpty";
    if (built.same(builtByteCount)) return "ByteCount";
    if (built.same(builtCharacterCount)) return "CharacterCount";
    if (built.same(builtCompare)) return "Compare";
    if (built.same(builtContains)) return "Contains";
    if (built.same(builtStartsWith)) return "StartsWith";
    if (built.same(builtEndsWith)) return "EndsWith";
    if (built.same(builtCodeAt)) return "CodeAt";
    if (built.same(builtUnits)) return "Units";
    if (built.same(builtWidth)) return "Width";
    return null;
}

export function textCall(program: Program, rows: BodyRows, row: Call, built: BuiltIn): Assign | null {
    const name = method(built);
    if (name === null) return null;
    let call = new TextCall(name);
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const value = whole(program, rows.taken.at(rows.pool.at(row.inputs, i)));
        if (value === null) return null;
        call.arguments.add(move(value));
    }
    const slot = row.result;
    return new Assign(slot === null ? null : slot.position, move(call));
}

export function joinText(program: Program, rows: BodyRows, row: Join): Assign | null {
    let call = new TextCall("Concat");
    for (let i: uint32 = 0; i < row.parts.count; i += 1) {
        const part = rows.taken.at(rows.pool.at(row.parts, i));
        let value = whole(program, part);
        if (is<Reference>(value)) {
            if (!is<Id<Slot>>(part) || !program.types.kind(rows.slots.at(part).type).same(kindString)) return null;
            value.take = true;
        } else if (!is<TextLiteral>(value)) return null;
        call.arguments.add(move(value));
    }
    let assign = new Assign(row.result.position, move(call));
    assign.install = true;
    return move(assign);
}
