import type { Source } from "../frame/source.js";
import type { FunctionValue } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import { type Forward, Host } from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import type { InstanceKey, ClosureKey } from "@core/storage/key";
import type { BodyList } from "@program/rows/body-list";
import { rowCount, rowAt } from "@platform/list";
import { bindingSlot } from "../frame/bindings.js";
import { armType } from "../../layout/shape.js";
import { writeStoredLoan, writeUse } from "../expressions/expression.js";
import { unionRead } from "../values/union.js";
import type { Suggestion } from "@program/targets/selection/suggestions";
import type { Frame } from "../frame/frame.js";
import { type Expression, Reference, Environment } from "../../tree/expression.js";
import { Declare } from "../../tree/statement.js";

function captureHome(frame: mut<Frame>, value: uint32, names: Suggestion): uint32 {
    const item: borrow<Expression> = frame.routine.expressions[value];
    const slot =
        is<Reference>(item) &&
        !item.constant &&
        !item.lend &&
        item.arm === null &&
        !item.descriptor &&
        item.materialize === null &&
        !item.borrowed &&
        !item.address &&
        !item.take &&
        !item.retain &&
        item.fields.len() === 0
            ? item.slot
            : null;
    let home: uint32;
    if (slot !== null) {
        home = slot;
    } else {
        const type = frame.routine.expressionTypes[value];
        home = frame.temporary(type, names);
        frame.emit(new Declare(home, value, false));
    }
    return home;
}

export function environment(
    frame: mut<Frame>,
    source: Source,
    node: FunctionValue<Use>,
    forward: Forward | null,
): uint32 {
    const id = node.functionId;
    const bodies: borrow<BodyList> = source.layout.shapes.selected.facts.bodies;
    const method =
        forward !== null
            ? forward.number
            : is<Id<ClosureKey>>(id)
              ? bodies.closure(id)
              : is<Id<InstanceKey>>(id)
                ? bodies.instance(id)
                : id.position;
    let result = new Environment(method);
    if (rowCount(node.captures) === 0) {
        return frame.add(move(result));
    }
    const nested = source.layout.shapes.selected.body(method, new Host());
    for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
        const binding = nested.binding(rowAt(nested.signature.captures, i));
        const formal = bindingSlot(source.layout, binding, armType(source.layout.shapes, binding.type));
        const use = rowAt(node.captures, i);
        let value: uint32;
        if (!formal.mode.isEmpty()) {
            value = writeStoredLoan(frame, source, use);
        } else {
            const observed = writeUse(frame, source, use);
            value =
                formal.type.keyword === "global::Tsonic.Runtime.UnionLoan"
                    ? unionRead(frame, source, use, observed)
                    : observed;
        }
        const home = captureHome(frame, value, source.body.expression(use.expression).names);
        result.captures.push(home);
    }
    return frame.add(move(result));
}
