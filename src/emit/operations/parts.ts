import type { BodyRows } from "@core/bodies/body";
import type { Unpack } from "@core/operations/parts";
import { Member, Reference } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";

export function unpack(rows: BodyRows, operation: Unpack, routine: mut<Routine>): void {
    for (let i: uint32 = 0; i < operation.parts.count; i += 1) {
        const slot = rows.pool.at(operation.parts, i);
        let value = new Reference(operation.value.position);
        value.fields.add(new Member("f", i));
        routine.statements.add(new Assign(slot.position, move(value)));
    }
}
