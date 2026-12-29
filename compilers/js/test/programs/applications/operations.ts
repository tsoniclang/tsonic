import { Call, Cast, Compare, type ExpressionKind, Negate, Projection, Read, Scalar } from "@core/bodies/expressions";
import { ReturnValue, Sequence, type StatementKind } from "@core/bodies/statements";
import { type borrow, is } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Host, type Invocation } from "@program/targets/control/bodies";
import { CopyValue, type ItemDelivery, MoveValue, type Suspension, type Use } from "@program/targets/control/events";
import type { JavaScriptRequest } from "../../../src/selection/request.js";

// Check the actual selected return before comparing the runtime values.
// The two bounds programs populate the list before that return.
export function selectedOperation(request: JavaScriptRequest, operation: string): boolean {
    const body = request.selection.body(request.bodies.at(0), new Host());
    const root: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(body.root).kind;
    if (!is<Sequence>(root) || rowCount(root.children) === 0) {
        return false;
    }
    const last = rowAt(root.children, rowCount(root.children) - 1);
    const exit: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(last).kind;
    if (!is<ReturnValue<Use>>(exit) || exit.value === null) {
        return false;
    }
    const use: borrow<Use> = exit.value;
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(use.expression).kind;
    if (operation === "add" || operation === "negate") {
        return is<Scalar<Use>>(kind) && (kind.right === null) === (operation === "negate");
    }
    if (operation === "less") {
        return is<Compare<Use>>(kind);
    }
    if (operation === "not") {
        return is<Negate<Use>>(kind);
    }
    if (operation === "narrow") {
        return is<Cast<Use>>(kind) && kind.numeric !== null;
    }
    if (operation === "through") {
        return is<Call<Use, Invocation>>(kind);
    }
    if (operation === "below") {
        return is<Projection<Use>>(kind);
    }
    if (operation === "copy") {
        return is<Read>(kind) && is<CopyValue>(use.access);
    }
    return operation === "move" && is<Read>(kind) && is<MoveValue>(use.access);
}
