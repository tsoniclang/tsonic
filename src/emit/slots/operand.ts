import { Id } from "@base/identity/id";
import { wholeSlot } from "@core/bodies/fillers";
import type { Verified } from "@core/bodies/verified";
import type { Constant } from "@core/storage/constant";
import type { Operand, PlaceId, Taken } from "@core/storage/place";
import type { SlotId } from "@core/storage/slot";
import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Variable, type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { constant } from "../values/constant.js";

export function whole(code: Verified, id: PlaceId): SlotId | null {
    return wholeSlot(code.body.rows, id);
}

export function taken(tree: mut<Tree>, frame: Frame, program: Program, value: Taken): Id<Expression> | null {
    if (is<Id<Constant>>(value)) return constant(tree, program, value);
    return tree.expressions.add(new Variable(frame.name(value)));
}

export function operand(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, value: Operand): Id<Expression> | null {
    if (is<Id<Constant>>(value)) return constant(tree, program, value);
    const slot = whole(code, value);
    if (slot === null) return null;
    return tree.expressions.add(new Variable(frame.name(slot)));
}
