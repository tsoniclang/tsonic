/** [lld]
 * Owns: The tasks of one expression that wait, and the results that they take
 * Excludes: What a task does
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { type owned, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type TypedExpression } from "../rows/expressions.js";
import { type Task, Method, ReceiverChoice, FirstElement, Listed } from "./tasks.js";
import { Peers } from "../values/peers.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { Apply } from "../calls/application.js";

export class Stack {
    failing: boolean;
    results: IdList<TypedExpression>;
    peers: Peers;
    base: NodeId | null;

    constructor() {
        design();
    }

    push(this: mut<Stack>, task: owned<Task>): void {
        design();
    }
    empty(): boolean {
        design();
    }
    next(this: mut<Stack>): Task {
        design();
    }

    probe(this: mut<Stack>, context: mut<Context>, rows: TypedRows, reports: mut<Reports>): void {
        design();
    }

    discard(this: mut<Stack>, context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): boolean {
        design();
    }

    stop(this: mut<Stack>, context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): void {
        design();
    }

    method(
        this: mut<Stack>,
        context: mut<Context>,
        rows: TypedRows,
        method: Method,
        receiver: NodeId,
        reports: mut<Reports>,
    ): void {
        design();
    }

    replay(
        this: mut<Stack>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        method: Method,
        apply: Apply | null,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    chosen(
        this: mut<Stack>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: ReceiverChoice,
        reports: mut<Reports>,
    ): void {
        design();
    }

    last(this: mut<Stack>, count: uint32): IdList<TypedExpression> {
        design();
    }

    literal(
        this: mut<Stack>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        listed: Listed,
        reports: mut<Reports>,
    ): void {
        design();
    }

    alike(
        this: mut<Stack>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        first: FirstElement,
        reports: mut<Reports>,
    ): void {
        design();
    }
}
