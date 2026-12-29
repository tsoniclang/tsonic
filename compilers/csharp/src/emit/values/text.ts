import type { Shapes } from "../../layout/size.js";
import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import { Join } from "@core/operations/build";
import { ScalarConstant } from "@core/storage/constant";
import type { Slot } from "@core/storage/slot";
import type { Program } from "@program/rows/program";
import {
    type Kind,
    kindBFloat16,
    kindChar,
    kindInt8,
    kindUInt8,
    kindInt16,
    kindUInt16,
    kindInt32,
    kindUInt32,
    kindInt64,
    kindUInt64,
    kindInt128,
    kindUInt128,
    kindString,
} from "@types/domains/domains";
import { Literal, Reference, TextCall, TextLiteral } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { whole } from "../slots/operand.js";

function formatPart(kind: Kind): string {
    if (kind.same(kindChar)) {
        return "Character";
    }
    return kind.same(kindBFloat16) ? "Brain" : "Of";
}

function decimal(kind: Kind): boolean {
    return (
        kind.same(kindInt8) ||
        kind.same(kindUInt8) ||
        kind.same(kindInt16) ||
        kind.same(kindUInt16) ||
        kind.same(kindInt32) ||
        kind.same(kindUInt32) ||
        kind.same(kindInt64) ||
        kind.same(kindUInt64) ||
        kind.same(kindInt128) ||
        kind.same(kindUInt128)
    );
}

export function joinText(shapes: Shapes, rows: Body, row: Join, skipFirst: boolean): Assign | null {
    const program: borrow<Program> = shapes.program;
    let call = new TextCall("Concat");
    let direct = true;
    for (let i: uint32 = skipFirst ? 1 : 0; i < row.parts.count; i += 1) {
        const part = rows.taken(rows.at(row.parts, i));
        let value = whole(shapes, part);
        let text = is<TextLiteral>(value);
        if (is<Reference>(value)) {
            if (!is<Id<Slot>>(part)) {
                return null;
            }
            const kind = program.types.kind(rows.slot(part).type);
            text = kind.same(kindString);
            if (decimal(kind) && call.integerAt === null) {
                call.integerAt = call.arguments.len();
            } else if (!text) {
                direct = false;
            }
            call.formats.push(formatPart(kind));
        } else if (is<Literal>(value)) {
            direct = false;
            if (is<Id<Slot>>(part)) {
                return null;
            }
            const constant = program.value(part);
            if (!is<ScalarConstant>(constant)) {
                return null;
            }
            call.formats.push(formatPart(constant.value.kind));
        } else if (is<TextLiteral>(value)) {
            call.formats.push("Of");
        } else {
            return null;
        }
        if (call.arguments.len() === 0 && i + 1 === row.parts.count && text) {
            return new Assign(row.result.position, move(value));
        }
        call.arguments.push(move(value));
    }
    if (!direct) {
        call.integerAt = null;
    }
    return new Assign(row.result.position, move(call));
}
