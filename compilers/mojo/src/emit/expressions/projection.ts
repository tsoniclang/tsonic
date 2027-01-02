import { is, type mut, type uint32 } from "@platform/core";
import { kindArray, kindList } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt } from "../../layout/class.js";
import { Subscript } from "../../tree/expression.js";
import { type ExpressionId, integer, member } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { PackedValue, insideArray, insideField, storedField } from "../values/packed.js";

export function projectField(frame: mut<Frame>, type: TypeId, position: uint32, value: ExpressionId): ExpressionId {
    const kind = frame.link.program.types.kind(type);
    const path = frame.packed(value);
    if (kind.same(kindArray) || kind.same(kindList)) {
        const index = integer(frame.link.tree, position);
        if (path !== null) {
            const element = frame.link.program.types.argument(type, 0);
            const next = insideArray(frame.link, path, index, element);
            return frame.packedValue(next);
        }
        return frame.link.tree.addExpression(new Subscript(value, index));
    }
    const field = frame.link.layout.fields.at(type, position);
    if (path !== null) {
        const next = insideField(frame.link, type, path, position, field.type);
        return frame.packedValue(next);
    }
    const name = frame.link.names.structs.field(type, field.name);
    const part = member(frame.link.tree, value, name);
    const stored = storedField(frame.link, type, position, part, field.type);
    return is<PackedValue>(stored) ? frame.packedValue(stored) : stored;
}
