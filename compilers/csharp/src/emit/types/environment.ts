import type { BodyList } from "@program/rows/body-list";
import type { Expression } from "../../tree/expression.js";
import { Id } from "@base/identity/id";
import type { InstanceKey, ClosureKey } from "@core/storage/key";
import { Lend, MoveValue } from "@program/targets/control/events";
import { rowAt, rowCount } from "@platform/list";
import { Declare } from "../../tree/statement.js";
import { BindingRef } from "@core/bodies/structure";
import { location } from "../expressions/places.js";
import { Environment, CaptureValue, Reference } from "../../tree/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { FunctionValue } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Forward } from "@program/targets/control/bodies";

export function environment(
    frame: mut<Frame>,
    source: Source,
    node: FunctionValue<Use>,
    captures: uint32[],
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
    let result = new Environment(method, null);
    for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
        const use = rowAt(node.captures, i);
        const value = captures[i];
        const item: borrow<Expression> = frame.routine.expressions[value];
        const slot = is<Reference>(item) ? item.slot : null;
        let home: uint32;
        if (slot !== null) {
            home = slot;
        } else {
            const type = frame.routine.expressionTypes[value];
            home = frame.temporary(type, "capture");
            frame.emit(new Declare(home, value, false));
        }
        const loan = is<Lend>(use.access);
        let capture = new CaptureValue(home, loan, false);
        if (loan && frame.routine.variables[home].backing.isEmpty()) {
            capture.place = capturePlace(frame, source, use, home);
        }
        result.captures.push(capture);
        result.releases = result.releases || (!loan && frame.routine.variables[home].type.storage());
    }
    return frame.add(move(result));
}

export function capturePlace(frame: mut<Frame>, source: Source, use: Use, home: uint32): uint32 | null {
    if (rowCount(use.support) === 1) {
        const part = rowAt(use.support, 0);
        if (part.reborrow && rowCount(part.part) === 0 && is<BindingRef>(part.backing.root)) {
            return location(frame, source, part.backing);
        }
    }
    return frame.add(new Reference(home));
}
