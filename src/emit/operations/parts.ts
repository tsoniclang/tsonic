import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { Unpack, type UnpackList } from "@core/operations/parts";
import { is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindArray, kindUnion } from "@types/domains/domains";
import { nullable } from "../../layout/union.js";
import { Decompose, Destination, Remainder } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";

export function parts(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Unpack | UnpackList): Decompose | null {
    const owner = taken(tree, frame, program, row.value);
    if (owner === null) return null;
    let named = new IdList<Destination>();
    if (is<Unpack>(row)) {
        for (let i: uint32 = 0; i < row.parts.count; i += 1) {
            const slot = code.body.rows.pool.at(row.parts, i);
            named.append(tree.destinations.add(new Destination(i, frame.name(slot))));
        }
        return new Decompose(owner, tree.destinations.run(named), null, 0, false);
    }
    const type = code.body.rows.slots.at(row.value).type;
    const element = program.types.argument(type, 0);
    const union = program.types.kind(element).same(kindUnion);
    if (union && row.count !== null && !nullable(program, element)) return null;
    for (let i: uint32 = 0; i < row.named.count; i += 1) {
        const part = code.body.rows.elements.at(code.body.rows.pool.at(row.named, i));
        named.append(tree.destinations.add(new Destination(part.position, frame.name(part.slot))));
    }
    const count = row.count;
    const skipped = row.others.skipped;
    const tail = row.others.tail;
    const fixed = skipped !== null && program.types.kind(code.body.rows.slots.at(skipped).type).same(kindArray);
    const rest = new Remainder(count === null ? null : frame.name(count), skipped === null ? null : frame.name(skipped),
        tail === null ? null : frame.name(tail), fixed);
    return new Decompose(owner, tree.destinations.run(named), rest, row.width, union);
}
