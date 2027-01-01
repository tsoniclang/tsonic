import { Id } from "@base/identity/id";
import type { ExpressionRef } from "@core/bodies/structure";
import type { InstanceKey } from "@core/storage/key";
import { Error, is, type mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import { readPassing, type TypeId } from "@types/rows/type-rows";
import { plainType } from "../../layout/shape.js";
import { runtimeCopyany, runtimeSameany } from "../../runtime/catalog.js";
import type { Type } from "../../tree/type.js";
import { applied, applied2 } from "../adapters/apply.js";
import { type ExpressionId, take } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { type Held, heldOf, holding } from "../frame/held.js";
import type { Reading } from "../frame/source.js";

// The type that the declaration gives the expression. Null where the body is written for one application.
export function declaredAt(frame: Frame, id: ExpressionRef): TypeId | null {
    const caller = frame.body.id;
    return frame.link.variables !== null && is<Id<InstanceKey>>(caller)
        ? frame.link.names.families.source.expression(caller, id)
        : null;
}

export function declaredUse(reading: Reading, frame: Frame, use: Use): TypeId | null {
    const saved = use.save;
    return saved === null ? declaredAt(frame, use.expression) : reading.body.binding(saved).declared;
}

// How a read of the expression is held: a loan of a parameter has one form for every type.
export function readHeld(reading: Reading, frame: mut<Frame>, id: ExpressionRef): Held {
    const declared = declaredAt(frame, id);
    return heldOf(frame.link, declared, reading.body.expression(id).type, readPassing);
}

function parameterOf(held: Held): Id<Type> {
    const parameter = held.parameter;
    if (parameter === null) {
        throw new Error("Expected a value of a parameter type");
    }
    return parameter;
}

// copyany[K](key). A number that the body owns only moves, because every other type does.
export function copiedParameter(frame: mut<Frame>, type: TypeId, held: Held, value: ExpressionId): ExpressionId {
    if (plainType(frame.link.program, type) && frame.link.tree.passes(value)) {
        return take(frame.link.tree, value);
    }
    const loan = holding(frame.link, value, held);
    return applied(frame.link, runtimeCopyany, parameterOf(held), loan);
}

// sameany[K](lendany(row.key), key)
export function sameParameter(frame: mut<Frame>, held: Held, left: ExpressionId, right: ExpressionId): ExpressionId {
    const first = holding(frame.link, left, held);
    const second = holding(frame.link, right, held);
    return applied2(frame.link, runtimeSameany, parameterOf(held), first, second);
}
