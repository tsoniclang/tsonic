import { Graph } from "@base/order/graph";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import {
    type ExpressionKind,
    type ConstructionPart,
    AppendRange,
    Call,
    Cast,
    Coalesce,
    Conditional,
    Construct,
    Initializer,
    Prefix,
    Projection,
    Read,
} from "@core/bodies/expressions";
import { type StatementKind, Declare, Destructure, ReturnValue, Store } from "@core/bodies/statements";
import { BindingRef } from "@core/bodies/structure";
import { type borrow, is, move, type owned, type mut, type uint32 } from "@platform/core";
import { editRow, type List, rowAt, rowCount } from "@platform/list";
import { ConstructorBody, Host, type Invocation, type SelectedBody } from "@program/targets/control/bodies";
import type { Use, ItemDelivery, Suspension, Location } from "@program/targets/control/events";
import type { Layout } from "../../layout/layout.js";
import type { Order } from "./order.js";

class Transfers {
    readonly starts: Uint32Vector;
    edges: Graph;

    constructor(starts: owned<Uint32Vector>, count: uint32) {
        this.starts = move(starts);
        this.edges = new Graph(count);
    }
}

// A result precedes the bindings of each body. An edge goes from the new owner
// to the previous one, so a read alone never asks for a mutable origin.
export function propagate(layout: Layout, hosts: Uint32Vector, rows: mut<List<Order>>): void {
    let starts = zeros(hosts.count());
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < hosts.count(); i += 1) {
        if (i < layout.bodies.count && !layout.demand.body(i)) {
            continue;
        }
        starts.replace(i, count + 1);
        count += 1 + rowAt(rows, hosts.at(i)).writesThrough.count();
    }
    let graph = new Transfers(move(starts), count);
    let marks = zeros(count);
    for (let i: uint32 = 0; i < hosts.count(); i += 1) {
        const start = graph.starts.at(i);
        if (start === 0) {
            continue;
        }
        const body = layout.selected.body(i, new Host());
        const order = rowAt(rows, hosts.at(i));
        for (let j: uint32 = 0; j < order.writesThrough.count(); j += 1) {
            if (order.writesThrough.at(j) !== 0) {
                marks.replace(start + j, 1);
            }
        }
        transfers(graph, layout, body, order);
    }
    graph.edges.spread(marks);
    for (let i: uint32 = 0; i < hosts.count(); i += 1) {
        const start = graph.starts.at(i);
        if (start !== 0) {
            let order = editRow(rows, hosts.at(i));
            for (let j: uint32 = 0; j < order.writesThrough.count(); j += 1) {
                order.writesThrough.replace(j, marks.at(start + j));
            }
        }
    }
}

function transfers(graph: mut<Transfers>, layout: Layout, body: SelectedBody, order: Order): void {
    const start = graph.starts.at(body.number);
    const form = body.form;
    if (is<ConstructorBody>(form)) {
        graph.edges.connect(start - 1, start + form.receiver.position);
    }
    for (let i: uint32 = 0; i < rowCount(order.handoffs); i += 1) {
        const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(
            rowAt(order.handoffs, i),
        ).kind;
        if (is<Declare<Use>>(node)) {
            const initial: borrow<Use | null> = node.initial;
            if (initial !== null) {
                supplier(graph, layout, body, start + node.binding.position, initial);
            }
        } else if (is<Store<Use>>(node)) {
            const place: borrow<Location | null> = body.place(node.place);
            if (place !== null && is<BindingRef>(place.root)) {
                supplier(graph, layout, body, start + place.root.position, node.value);
            }
        } else if (is<Destructure<Use>>(node)) {
            for (let j: uint32 = 0; j < rowCount(node.parts); j += 1) {
                const binding = rowAt(node.parts, j).binding;
                if (binding !== null && body.binding(binding).mode.owned()) {
                    supplier(graph, layout, body, start + binding.position, node.source);
                }
            }
        } else if (is<ReturnValue<Use>>(node)) {
            const value: borrow<Use | null> = node.value;
            if (value !== null) {
                supplier(graph, layout, body, start - 1, value);
            }
        }
    }
    for (let i: uint32 = 0; i < rowCount(order.calls); i += 1) {
        const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(rowAt(order.calls, i)).kind;
        if (!is<Call<Use, Invocation>>(call)) {
            continue;
        }
        const number = layout.directBody(call.target);
        if (number === null || graph.starts.at(number) === 0) {
            continue;
        }
        const target = layout.selected.body(number, new Host());
        const receiver = target.signature.receiver;
        const input: borrow<Use | null> = call.receiver;
        if (receiver !== null && input !== null && target.binding(receiver).mode.owned()) {
            const destination = graph.starts.at(number) + receiver.position;
            supplier(graph, layout, body, destination, input);
        }
        for (let j: uint32 = 0; j < rowCount(call.inputs) && j < rowCount(target.signature.parameters); j += 1) {
            const parameter = rowAt(target.signature.parameters, j);
            if (target.binding(parameter).mode.owned()) {
                const destination = graph.starts.at(number) + parameter.position;
                supplier(graph, layout, body, destination, rowAt(call.inputs, j));
            }
        }
    }
}

function supplier(graph: mut<Transfers>, layout: Layout, body: SelectedBody, holder: uint32, input: Use): void {
    const row = body.expression(input.expression);
    if (!row.reachable || !input.mode.owned() || !layout.changes(row.type)) {
        return;
    }
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    if (is<Read>(node)) {
        if (is<BindingRef>(node.root)) {
            graph.edges.connect(holder, graph.starts.at(body.number) + node.root.position);
        }
    } else if (is<Call<Use, Invocation>>(node)) {
        const number = layout.directBody(node.target);
        if (number !== null && graph.starts.at(number) !== 0) {
            graph.edges.connect(holder, graph.starts.at(number) - 1);
        }
    } else if (is<Conditional<Use>>(node)) {
        supplier(graph, layout, body, holder, node.yes);
        supplier(graph, layout, body, holder, node.no);
    } else if (is<Coalesce<Use>>(node)) {
        supplier(graph, layout, body, holder, node.left);
        supplier(graph, layout, body, holder, node.fallback);
    } else if (is<Prefix<Use>>(node)) {
        supplier(graph, layout, body, holder, node.result);
    } else if (is<Cast<Use>>(node)) {
        supplier(graph, layout, body, holder, node.value);
    } else if (is<Projection<Use>>(node)) {
        const place: borrow<Location | null> = body.place(input);
        if (place !== null && is<BindingRef>(place.root)) {
            graph.edges.connect(holder, graph.starts.at(body.number) + place.root.position);
        } else {
            supplier(graph, layout, body, holder, node.base);
        }
    } else if (is<Construct<Use>>(node)) {
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            const part: borrow<ConstructionPart<Use>> = rowAt(node.parts, i);
            if (is<Initializer<Use>>(part)) {
                supplier(graph, layout, body, holder, part.value);
            } else if (is<AppendRange<Use>>(part)) {
                supplier(graph, layout, body, holder, part.source);
            } else {
                supplier(graph, layout, body, holder, part.source);
                for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
                    supplier(graph, layout, body, holder, rowAt(part.fields, j).value);
                }
            }
        }
    }
}
