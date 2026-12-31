import { kindUnion } from "@types/domains/domains";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Declare } from "@core/bodies/statements";
import { Id } from "@base/identity/id";
import { type ExpressionKind, FunctionValue } from "@core/bodies/expressions";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use, Suspension } from "@program/targets/control/events";
import type { ClosureKey } from "@core/storage/key";
import { type borrow, type mut, is } from "@platform/core";
import { Absurd, Excluded } from "../../tree/expression.js";
import { Declare as Local, Storage } from "../../tree/statement.js";
import { Parameter } from "../../tree/type.js";
import { localMode, retainReference } from "../frame/bindings.js";
import { ArmSource } from "../values/arm.js";
import { convertUnion, storedView, deliverUnion, wholeArgument } from "../values/union.js";
import { writeUse } from "../expressions/expression.js";
import { bindValue, discard } from "../expressions/places.js";
export function writeDeclare(frame: mut<Frame>, page: Source, node: Declare<Use>): boolean {
    const initial: borrow<Use | null> = node.initial;
    if (initial !== null) {
        const binding = page.body.binding(node.binding);
        if (binding.storage.directCallOnly) {
            const source = page.body.expression(initial.expression);
            const fn: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.kind;
            if (is<FunctionValue<Use>>(fn)) {
                const target = fn.functionId;
                if (is<Id<ClosureKey>>(target)) {
                    frame.bindDirect(node.binding, initial.expression, target);
                }
            }
        }
    }
    const destination = page.body.binding(node.binding);
    const lent = destination.mode.owned() && localMode(page.layout, destination).read();
    const whole = page.wholeBinding(node.binding);
    if (whole && initial !== null) {
        frame.wholeInputs.insert(initial.expression.position, 0, 1);
    }
    const outer = frame.initialRead;
    frame.initialRead = lent && initial !== null ? initial.expression : null;
    const given = initial === null ? null : writeUse(frame, page, initial, node.complete);
    frame.initialRead = outer;
    if (given !== null && is<Absurd | Excluded>(frame.tree.expressionAt(given))) {
        discard(frame, given);
        return false;
    }
    let value = given;
    if (given !== null && initial !== null) {
        if (whole) {
            value = wholeArgument(frame, page, initial, given, destination.type);
        } else if (!lent) {
            value = deliverUnion(frame, page, initial, given, destination.type);
        } else if (page.layout.viewAddress(destination.type) && !storedView(frame, page, initial)) {
            const type = page.body.expression(initial.expression).type;
            if (type.same(destination.type) && page.program.types.kind(type).same(kindUnion)) {
                const address = wholeArgument(frame, page, initial, given, type);
                value = address;
                const home = frame.name(node.binding);
                retainReference(frame.tree, home, address);
            } else {
                const input = new ArmSource(type, given, false, false);
                value = convertUnion(frame, page, input, destination.type, true);
            }
        }
    }
    const name = frame.name(node.binding);
    if (frame.tree.bindings.at(name).manual) {
        const parameter = new Parameter(name, frame.type(page, node.binding));
        let home = new Storage(parameter, false);
        home.initial = value;
        frame.statement(home);
    } else if (value !== null) {
        bindValue(frame, page, node.binding, value, true);
        frame.startValue(node.binding);
    } else {
        const parameter = new Parameter(name, frame.type(page, node.binding));
        let declaration = new Local(parameter);
        declaration.authored = true;
        frame.statement(declaration);
    }
    return true;
}
