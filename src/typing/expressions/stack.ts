import { IdList } from "../../base/identity/list.js";
import { move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedExpression } from "../rows/expressions.js";
import type { Task } from "./tasks.js";
import { Peers } from "../values/peers.js";

// What waits while one expression is being checked. A task puts the tasks for its operands on top and takes their results.
export class Stack {
    private pending: List<Task>;
    results: IdList<TypedExpression>;
    // How many checked operations there have been.
    checks: uint32;
    peers: Peers;
    // The receiver of the member that is being read.
    base: NodeId | null;

    constructor() {
        this.pending = createList<Task>();
        this.results = new IdList<TypedExpression>();
        this.checks = 0;
        this.peers = new Peers();
        this.base = null;
    }

    push(this: mut<Stack>, task: Task): void { appendRow(this.pending, task); }
    empty(): boolean { return rowCount(this.pending) === 0; }
    next(this: mut<Stack>): Task { return popRow(this.pending); }

    // The last results, in their order.
    last(this: mut<Stack>, count: uint32): IdList<TypedExpression> {
        const rest = this.results.count() - count;
        let taken = new IdList<TypedExpression>();
        for (let position: uint32 = 0; position < count; position += 1) taken.append(this.results.at(rest + position));
        this.results.truncate(rest);
        return move(taken);
    }
}
