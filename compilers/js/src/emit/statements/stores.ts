import { type ExpressionKind, Interpolate, Read } from "@core/bodies/expressions";
import { rowAt, rowCount } from "@platform/list";
import { signalReplacement as replacement, type Invocation } from "@program/targets/control/bodies";
import { explicitWork, nativeStep } from "../cleanup/groups.js";
import { writeSignal, complete, quiet } from "../cleanup/entries.js";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { Store, type Update } from "@core/bodies/statements";
import { BindingRef, type Point } from "@core/bodies/structure";
import type { Suspension, Use } from "@program/targets/control/events";
import type { Block } from "../../tree/block.js";
import { ListShape } from "../../layout/model/shape.js";
import { runtimeAppendAll, runtimeAppendBytes } from "../../runtime/catalog.js";
import { keywordEmpty } from "../../tree/literal.js";
import { operatorNotEqual } from "../../tree/operator.js";
import { If } from "../../tree/statement.js";
import { binary, type ExpressionId, integer, nothing, reference } from "../frame/expression.js";
import { Whole } from "../values/slice.js";
import { Assign, Choice } from "../../tree/expression.js";
import { declare } from "../frame/declarations.js";
import { eventAt } from "../frame/events.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Address, Stored } from "../frame/address.js";
import { content, held } from "../values/place.js";

// The join consumes the old text first. An intervening prefix in another
// part will save that first argument by the ordinary argument rule.
export function directPrevious(frame: Frame, source: Source, node: Store<Use>): boolean {
    const previous = node.previous;
    if (
        previous === null ||
        node.condition !== null ||
        !frame.homes.unnamed(previous.saved) ||
        !quiet(frame, source, previous.old)
    ) {
        return false;
    }
    const parts: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(
        node.value.expression,
    ).kind;
    if (!is<Interpolate<Use>>(parts) || rowCount(parts.parts) === 0) {
        return false;
    }
    const first = rowAt(parts.parts, 0);
    const read: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(first.expression).kind;
    if (!is<Read>(read) || (read.acquire !== null && !quiet(frame, source, read.acquire))) {
        return false;
    }
    const root = read.root;
    return is<BindingRef>(root) && root.position === previous.saved.position;
}

export function replace(
    frame: mut<Frame>,
    source: Source,
    node: Store<Use> | Update<Use>,
    destination: Address,
    value: Stored,
): void {
    const before = is<Store<Use>>(node) ? node.replace : node.replace;
    const after = is<Store<Use>>(node) ? node.install : node.install;
    const event = eventAt(source.body, before);
    // The right operand is observed even if ending the old owner subsequently fails.
    const simple = !explicitWork(frame, source, event, replacement);
    const prepared = simple && frame.prefix === null ? value : held(frame, value);
    const assignment = install(frame, source, destination, prepared, after);
    if (!simple) {
        writeSignal(frame, source, event, replacement, assignment);
        return;
    }
    nativeStep(frame, source, event, replacement);
    for (let i: uint32 = 0; i < assignment.count; i += 1) {
        const item = frame.link.tree.identity(assignment, i);
        frame.include(item);
    }
}

function installedValue(frame: mut<Frame>, source: Source, value: ExpressionId): ExpressionId {
    const binding = frame.prefix;
    const store = frame.storing;
    if (binding === null || store === null) {
        return value;
    }
    const type = frame.prefixType;
    const shape = type === null ? null : source.layout.shapes.at(type);
    if (type === null || !is<ListShape>(shape)) {
        throw new Error("A list prefix needs its list type");
    }
    const prefix = reference(frame.link.tree, binding);
    const empty = frame.link.tree.addExpression(keywordEmpty);
    const present = binary(frame.link.tree, operatorNotEqual, prefix, empty);
    const suffix = new Whole(frame, source, type, value);
    let inputs = suffix.behind(frame, prefix);
    inputs.append(shape.packed ? integer(frame.link.tree, 0) : nothing(frame.link.tree));
    frame.enter();
    const append = frame.link.invoke(shape.packed ? runtimeAppendBytes : runtimeAppendAll, inputs);
    frame.effect(append);
    const body = frame.leave();
    const yes = frame.link.tree.block(body);
    frame.statement(new If(present, yes, null));
    return frame.link.tree.addExpression(new Choice(present, prefix, value));
}

export function install(frame: mut<Frame>, source: Source, destination: Address, value: Stored, at: Point): Block {
    frame.enter();
    const unset = frame.unset;
    const result = installedValue(frame, source, value.value);
    if (unset !== null) {
        frame.unset = null;
        declare(frame, source, unset, new Stored(result, null));
        const local = frame.homes.name(unset);
        frame.link.tree.declareOnce(local);
        complete(frame, source, at);
        const declaration = frame.leave();
        return frame.link.tree.block(declaration);
    }
    const target = content(frame.link.tree, destination);
    const write = frame.link.tree.addExpression(new Assign(target, result));
    frame.effect(write);
    const companion = destination.companion;
    const key = value.key;
    if (companion !== null && key !== null) {
        const installKey = frame.link.tree.addExpression(new Assign(companion, key));
        frame.effect(installKey);
    }
    complete(frame, source, at);
    const items = frame.leave();
    return frame.link.tree.block(items);
}
