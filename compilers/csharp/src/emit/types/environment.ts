import type { Source } from "../frame/source.js";
import type { FunctionValue } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import { type Forward } from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import type { InstanceKey, ClosureKey } from "@core/storage/key";
import type { BodyList } from "@program/rows/body-list";
import type { Suggestion } from "@program/targets/selection/suggestions";
import type { Frame } from "../frame/frame.js";
import { functionKey } from "../../tree/callable.js";
import { Environment, type Expression, Reference } from "../../tree/expression.js";
import { arrowArguments } from "./signature.js";
import { Declare } from "../../tree/statement.js";

export function captureHome(frame: mut<Frame>, value: uint32, names: Suggestion): uint32 {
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

function environmentMethod(source: Source, node: FunctionValue<Use>, forward: Forward | null): uint32 {
    const id = node.functionId;
    const bodies: borrow<BodyList> = source.layout.shapes.selected.facts.bodies;
    return forward !== null
        ? forward.number
        : is<Id<ClosureKey>>(id)
          ? source.layout.shapes.table.routines.first(bodies.closure(id))
          : is<Id<InstanceKey>>(id)
            ? bodies.instance(id)
            : id.position;
}

// The class of a function value, before its captures are known.
export function environmentOf(
    source: Source,
    node: FunctionValue<Use>,
    forward: Forward | null,
    type: string,
): Environment {
    const method = environmentMethod(source, node, forward);
    const target = node.functionId;
    const native = forward === null && !is<Id<ClosureKey> | Id<InstanceKey>>(target);
    const named = native || (forward === null && is<Id<InstanceKey>>(target));
    // An arrow is a class itself. A function with a name has one class for each type that it is a value of.
    let result = new Environment(method, named ? functionKey(method, native, type) : "");
    if (is<Id<ClosureKey>>(target) && forward === null) {
        result.parameters = arrowArguments(source.layout.shapes, source.layout.shapes.body(method));
    }
    return move(result);
}
