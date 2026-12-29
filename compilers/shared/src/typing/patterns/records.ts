import type { Reports } from "../../diagnostics/reports.js";
import { Error, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { RecordFields } from "../../types/rows/records.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, RecordPart } from "../rows/expressions.js";
import type { LocalId } from "../rows/locals.js";
import { taken } from "./steps.js";

// A record of the values that some locals have: the rest of a pattern, or all names of a pattern of a module.
export class Gathering {
    private fields: RecordFields;
    private values: List<ExpressionId>;

    constructor() {
        this.fields = new RecordFields();
        this.values = createList<ExpressionId>();
    }

    count(): uint32 {
        return this.fields.count();
    }

    add(this: mut<Gathering>, rows: mut<TypedRows>, name: string, node: NodeId, local: LocalId): void {
        const type = rows.locals.at(local).type;
        const value = taken(rows, node, local);
        this.fields.part(name, type, rows.locals.at(local).content);
        appendRow(this.values, value);
    }

    // Null if the type cannot be made any more.
    record(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, reports: mut<Reports>): ExpressionId | null {
        const site = context.bindings.syntax().span(node);
        const type = context.headers.editTypes().record(this.fields, reports, site);
        if (type === null) {
            return null;
        }
        let parts = createList<RecordPart>();
        for (let position: uint32 = 0; position < rowCount(this.values); position += 1) {
            const slot = context.headers.types().fieldPosition(type, this.fields.names.at(position));
            if (slot === null) {
                throw new Error("The record has no such field");
            }
            const value: ExpressionId = rowAt(this.values, position);
            appendRow(
                parts,
                new RecordPart(value, slot, this.fields.type(position), this.fields.names.access(position)),
            );
        }
        const literal = rows.record(parts);
        return rows.expression(node, type, literal);
    }
}
