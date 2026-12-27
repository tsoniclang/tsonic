import type { OperationId } from "@core/operations/operation";
import { pattern } from "@program/reads/pattern";
import { fieldName } from "../../layout/class.js";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { Unpack, UnpackList } from "@core/operations/parts";
import { is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindArray } from "@types/domains/domains";
import { Forms } from "../types/typing.js";
import { lift } from "../values/union.js";
import { Builtin, type Expression } from "../../tree/expression.js";
import { Decompose, Destination, Remainder } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";

export function parts(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, id: OperationId): Decompose | null {
    const row = code.body.row(id).operation;
    if (!is<Unpack>(row) && !is<UnpackList>(row)) return null;
    const source = is<Unpack>(row) ? row.value : row.value;
    const owner = taken(tree, frame, program, source);
    if (owner === null) return null;
    const type = code.body.slot(source).type;
    let named = new IdList<Destination>();
    if (is<Unpack>(row)) {
        for (let i: uint32 = 0; i < row.parts.count; i += 1) {
            const slot = code.body.at(row.parts, i);
            named.append(tree.destinations.add(new Destination(0, frame.name(slot), null, fieldName(program, frame.layout.fields, type, i))));
        }
        return new Decompose(owner, tree.destinations.run(named), null, 0);
    }
    const gaps = pattern(code.body, id);
    const element = program.types.argument(type, 0);
    const empty = tree.expressions.run(new IdList<Expression>());
    for (let i: uint32 = 0; i < row.named.count; i += 1) {
        const part = code.body.element(code.body.at(row.named, i));
        const output = code.body.slot(part.slot).type;
        const next = tree.expressions.add(new Builtin("items.next", empty, false));
        const value = row.count === null ? null : lift(tree, new Forms(program, frame.layout), element, output, next);
        const gap = gaps.at(i);
        const after = gap.after;
        if (after === null) return null;
        named.append(tree.destinations.add(new Destination(after - gap.first, frame.name(part.slot), value, "")));
    }
    const count = row.count;
    const last = gaps.at(row.named.count);
    const skipped = last.destination;
    const end = last.after;
    const tail = end === null ? null : gaps.at(row.named.count + 1).destination;
    const fixed = skipped !== null && program.types.kind(code.body.slot(skipped).type).same(kindArray);
    const rest = new Remainder(count === null ? null : frame.name(count), skipped === null ? null : frame.name(skipped),
        tail === null ? null : frame.name(tail), fixed, end === null ? 0 : end - last.first);
    return new Decompose(owner, tree.destinations.run(named), rest, end ?? 0);
}
