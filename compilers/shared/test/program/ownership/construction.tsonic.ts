import type { Facts } from "../../../src/program/targets/selection/facts.js";
import { Construct, Initializer } from "../../../src/core/bodies/expressions.js";
import { Sequence, Store } from "../../../src/core/bodies/statements.js";
import { BindingRef, Complete, ExpressionRef, samePoint, StatementRef } from "../../../src/core/bodies/structure.js";
import { Error, is, move, type borrow, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../src/platform/list.js";
import { ConstructorBody, Host } from "../../../src/program/targets/control/bodies.js";
import { FieldPath, type Location, type Use } from "../../../src/program/targets/control/events.js";
import type { Sample } from "../client.tsonic.js";

export function fields(sample: Sample, at: uint32): List<uint32> {
    const body = sample.body();
    const row = body.expression(new ExpressionRef(body.owner, at));
    if (!is<Construct<Use>>(row.kind)) {
        throw new Error("Expected construction");
    }
    let positions = createList<uint32>();
    for (let i: uint32 = 0; i < rowCount(row.kind.parts); i += 1) {
        const part = rowAt(row.kind.parts, i);
        if (!is<Initializer<Use>>(part)) {
            throw new Error("Expected an explicit field");
        }
        const event = rowAt(row.events, part.install.phase);
        const node = part.install.node;
        if (!is<Complete>(event.phase) || !is<ExpressionRef>(node) || node.position !== at) {
            throw new Error("Initializer belongs to a different construction");
        }
        if (!samePoint(part.install, row.kind.complete) || !samePoint(part.value.handoff, part.install)) {
            throw new Error("Field installed outside its handoff");
        }
        appendRow(positions, part.position);
    }
    return move(positions);
}

// Read the selected receiver's own stores in source order. A later store
// of the same field must still have its own replacement and install.
export function receiverStores(sample: Sample): List<uint32> {
    let positions = createList<uint32>();
    const facts: borrow<Facts> = sample.selection.facts;
    for (let i: uint32 = 0; i < facts.bodies.instances; i += 1) {
        if (!facts.index.body(i)) {
            continue;
        }
        const body = sample.selection.body(i, new Host());
        if (!is<ConstructorBody>(body.form)) {
            continue;
        }
        const root = body.statement(body.root);
        if (!is<Sequence>(root.kind)) {
            throw new Error("Expected constructor sequence");
        }
        for (let j: uint32 = 0; j < rowCount(root.kind.children); j += 1) {
            const statement = rowAt(root.kind.children, j);
            const row = body.statement(statement);
            if (!is<Store<Use>>(row.kind)) {
                continue;
            }
            const place: borrow<Location | null> = body.place(row.kind.place);
            if (place === null || !is<BindingRef>(place.root) || place.root.position !== body.form.receiver.position) {
                continue;
            }
            if (rowCount(place.path) !== 1) {
                continue;
            }
            const leaf = rowAt(place.path, 0);
            const node = row.kind.install.node;
            if (!is<FieldPath>(leaf) || !is<StatementRef>(node) || node.position !== statement.position) {
                throw new Error("Expected receiver field installation");
            }
            if (row.kind.replace.phase >= row.kind.install.phase) {
                throw new Error("Receiver installed before replacement");
            }
            appendRow(positions, leaf.index);
        }
    }
    return move(positions);
}
