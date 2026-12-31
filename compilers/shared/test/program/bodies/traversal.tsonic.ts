import { Cursor, Elements, Loop, Producer, Scalars, Sequence, Traversal } from "../../../src/core/bodies/statements.js";
import { BindingRef, Deliver, StatementRef } from "../../../src/core/bodies/structure.js";
import { Error, is, move, type uint32 } from "../../../src/platform/core.js";
import { rowAt, rowCount } from "../../../src/platform/list.js";
import type { SelectedBody } from "../../../src/program/targets/control/bodies.js";
import {
    CopyValue,
    type ItemDelivery,
    Lend,
    type Suspension,
    type Use,
} from "../../../src/program/targets/control/events.js";

type Walk = Traversal<Use, Suspension, ItemDelivery>;

export class Delivery {
    readonly protocol: string;
    readonly access: string;
    readonly unchanged: boolean;
    readonly requiresBacking: boolean;
    readonly addressRequired: boolean;

    constructor(loop: Walk, requiresBacking: boolean, addressRequired: boolean) {
        this.addressRequired = addressRequired;
        this.requiresBacking = requiresBacking;
        const answer = loop.deliver;
        if (is<Elements>(loop.protocol)) {
            this.protocol = "elements";
        } else if (is<Cursor<Use>>(loop.protocol)) {
            this.protocol = "cursor";
        } else if (is<Scalars>(loop.protocol)) {
            this.protocol = "scalars";
        } else if (is<Producer>(loop.protocol)) {
            this.protocol = "producer";
        } else {
            throw new Error("Unknown traversal protocol");
        }
        this.access = is<Lend>(answer.access) ? "lend" : is<CopyValue>(answer.access) ? "copy" : "move";
        this.unchanged = answer.sourceUnchanged;
    }
}

// Follow the selected statement children, including an enclosing loop.
export function delivery(body: SelectedBody): Delivery {
    const found = inBlock(body, body.root);
    if (found === null) {
        throw new Error("Expected a traversal");
    }
    return move(found);
}

function inBlock(body: SelectedBody, block: StatementRef): Delivery | null {
    const root = body.statement(block);
    if (!is<Sequence>(root.kind)) {
        return null;
    }
    for (let i: uint32 = 0; i < rowCount(root.kind.children); i += 1) {
        const ref = rowAt(root.kind.children, i);
        const statement = body.statement(ref);
        if (is<Loop<Use>>(statement.kind)) {
            const inner = inBlock(body, statement.kind.body);
            if (inner !== null) {
                return move(inner);
            }
        }
        if (!is<Walk>(statement.kind)) {
            continue;
        }
        const point = statement.kind.deliver.point;
        const node = point.node;
        if (!is<StatementRef>(node) || node.owner.serial !== body.owner.serial || node.position !== ref.position) {
            throw new Error("Item delivery names a different occurrence");
        }
        const event = rowAt(statement.events, point.phase);
        if (!is<Deliver>(event.phase) || !event.reachable) {
            throw new Error("Expected an executable delivery");
        }
        if (is<Cursor<Use>>(statement.kind.protocol) && statement.kind.protocol.advance.mode.owned()) {
            const result = statement.kind.protocol.advance.save;
            const cursor = statement.kind.source.save;
            if (
                result === null ||
                cursor === null ||
                result.position === cursor.position ||
                result.position === statement.kind.item.position
            ) {
                throw new Error("Expected a separate home for the cursor result before delivery");
            }
            body.binding(result);
        }
        const item = body.binding(statement.kind.item);
        if (item.scope.owner.serial !== body.owner.serial) {
            throw new Error("Item binding belongs to a different body");
        }
        // A returned element loan keeps the source alive through support.
        // No address of the iteration binding is needed for that.
        let backingEscapes = false;
        for (let j: uint32 = 0; j < rowCount(item.storage.support); j += 1) {
            const origin = rowAt(item.storage.support, j).backing.root;
            if (is<BindingRef>(origin) && body.binding(origin).storage.escapes) {
                backingEscapes = true;
            }
        }
        return new Delivery(statement.kind, backingEscapes, item.storage.addressRequired);
    }
    return null;
}
