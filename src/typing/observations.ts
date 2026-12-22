import { Id } from "../base/id.js";
import { Table } from "../base/table.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { rowAt, rowCount } from "../platform/list.js";
import type { Node, NodeId } from "../syntax/node.js";
import type { TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import { DirectCall, FunctionReference, Projection, Read, type TypedExpression } from "./expressions.js";
import type { Local } from "./locals.js";

class Observation<K> implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly definition: NodeId | null;
    readonly selected: Id<K> | null;

    constructor(type: TypeId, definition: NodeId | null, selected: Id<K> | null) {
        this.type = type;
        this.definition = definition;
        this.selected = selected;
    }
}

// Tools can retain these ids after dropping each body. K belongs to the caller that publishes instances.
export class SourceFacts<K> {
    private nodes: Table<Node, Observation<K> | null>;

    constructor(count: uint32) {
        this.nodes = new Table<Node, Observation<K> | null>();
        for (let i: uint32 = 0; i < count; i += 1) this.nodes.append(null);
    }

    record(this: mut<SourceFacts<K>>, bindings: Bindings, rows: TypedRows): void {
        for (let i: uint32 = 0; i < rowCount(rows.arrows); i += 1) this.record(bindings, rowAt(rows.arrows, i).rows);
        for (let i: uint32 = 0; i < rows.locals.count(); i += 1) {
            const local = rows.locals.at(new Id<Local>(i));
            this.nodes.exchange(local.site, new Observation<K>(local.type, local.site, null));
        }
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const row = rows.expressions.at(new Id<TypedExpression>(i));
            const meaning = row.meaning;
            const definition = is<Read>(meaning) ? rows.locals.at(meaning.local).site
                : is<Projection>(meaning) ? bindings.nameNode(meaning.field)
                : is<FunctionReference>(meaning) ? bindings.definition(meaning.target.declaration)
                : is<DirectCall>(meaning) ? bindings.definition(meaning.target.declaration) : null;
            this.nodes.exchange(row.node, new Observation<K>(row.type, definition, null));
        }
    }

    select(this: mut<SourceFacts<K>>, node: NodeId, instance: Id<K>): void {
        const row: Observation<K> | null = this.nodes.at(node);
        if (row === null || row.definition === null) throw new Error("No callable at selection");
        this.nodes.exchange(node, new Observation<K>(row.type, row.definition, instance));
    }

    typeAt(node: NodeId): TypeId | null {
        const row = this.nodes.at(node);
        return row === null ? null : row.type;
    }

    definitionAt(node: NodeId): NodeId | null {
        const row = this.nodes.at(node);
        return row === null ? null : row.definition;
    }

    selectedAt(node: NodeId): Id<K> | null {
        const row = this.nodes.at(node);
        return row === null ? null : row.selected;
    }
}
