import { CapturedOrigins } from "../types/receiver.js";
import { IdList } from "@base/identity/list";
import type { ClosureId } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import { runtimeCall } from "../adapters/apply.js";
import { typeValue, invoke0, invoke, named, take, method1 } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { heldAs, holding } from "../frame/held.js";
import { captureName, captureSlot, environmentType } from "../types/environment.js";
import { contentType, readFrom, storeType } from "../types/typing.js";
import { grant } from "../expressions/origins.js";
import { runtimeNewobject } from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { Evaluate } from "../../tree/statement.js";

export function makeEnvironment(
    frame: mut<Frame>,
    id: ClosureId,
    values: IdList<Expression>,
    origins: CapturedOrigins,
): ExpressionId {
    let fields = new IdList<Expression>();
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        const row = captureSlot(frame.link, id, i);
        const fieldType = row.type;
        const mode = row.content;
        const held = heldAs(frame.link, fieldType, mode);
        const from = mode.mutable() ? origins.change : origins.read;
        let value =
            from === null ? holding(frame.link, values.at(i), held) : grant(frame.link, from, values.at(i), held);
        if (mode.owned() && frame.link.layout.environments.kept(id, i)) {
            const form = contentType(frame.link, fieldType, mode);
            const kept = storeType(frame.link, form, true);
            const make = typeValue(frame.link.tree, kept);
            const empty = invoke0(frame.link.tree, make);
            const home = frame.temporary(empty, false);
            const fill = method1(frame.link.tree, home, "fill", value);
            frame.statement(new Evaluate(fill, true));
            value = take(frame.link.tree, home);
        }
        fields.append(named(frame.link.tree, captureName(i), value));
    }
    const closed = environmentType(frame.link, id);
    const form = readFrom(frame.link, closed, origins.read, origins.change);
    const make = typeValue(frame.link.tree, form);
    return invoke(frame.link.tree, make, fields);
}

export function settleCaptures(
    frame: mut<Frame>,
    id: ClosureId,
    values: IdList<Expression>,
    origins: CapturedOrigins,
): ExpressionId {
    const environment = makeEnvironment(frame, id, values, origins);
    return runtimeCall(frame.link, runtimeNewobject, environment);
}
