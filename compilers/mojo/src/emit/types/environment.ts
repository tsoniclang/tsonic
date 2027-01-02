import { protocolChanges } from "../frame/origins.js";
import { needsFrame } from "../../selection/frames.js";
import { Host } from "@program/targets/control/bodies";
import { holding } from "../frame/held.js";
import { heldChange } from "../frame/held.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ClosureId } from "@core/storage/key";
import type { Input } from "@core/storage/signature";
import type { mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { applied } from "../adapters/apply.js";
import { member, method0, method1, reference, load } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { ending, Endings } from "../releases/ending.js";
import { loopParameter } from "../frame/arguments.js";
import { readFrom, contentType, origin, pointerTo, storeType, openInput } from "./typing.js";
import { releaseName } from "../../layout/view.js";
import { concat, decimal } from "../../platform/format.js";
import { runtimeFailure, runtimeTakeobject } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { receiver } from "../../tree/expression.js";
import { copyNever, Method, StructEnd, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If } from "../../tree/statement.js";
import type { Statement } from "../../tree/statement.js";
import {
    originRead,
    Parameter,
    conventionEnd,
    conventionRead,
    Outcome,
    Type,
    conventionChange,
} from "../../tree/type.js";

export const objectName = "object";

// The same capture position names a field at construction, on access and at release.
export function captureName(position: uint32): string {
    return concat("capture_", decimal(position));
}

export function captureSlot(link: Link, id: ClosureId, position: uint32): Input {
    return rowAt(link.layout.selected.environment(id), position);
}

export function captureCount(link: Link, id: ClosureId): uint32 {
    return rowCount(link.layout.selected.environment(id));
}

// Whether the struct has a parameter for loans for reading, or for change.
export function lends(link: Link, id: ClosureId, change: boolean): boolean {
    const plan = link.layout.environments.convention(id);
    return change ? plan.changes : plan.reads;
}

// add_captures[ImmUnsafeAnyOrigin]
export function environmentType(link: mut<Link>, id: ClosureId): Id<Type> {
    const binding = link.environment(id);
    let inputs = new IdList<Type>();
    if (lends(link, id, false)) {
        const reads = origin(link, false);
        inputs.append(reads);
    }
    if (lends(link, id, true)) {
        const changes = origin(link, true);
        inputs.append(changes);
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(binding, run));
}

// The only supplier visible to a dispatch method is its callable.
export function boxedEnvironment(link: mut<Link>, id: ClosureId): Id<Type> {
    const form = environmentType(link, id);
    if (!lends(link, id, false)) {
        return form;
    }
    const read = link.plain(originRead);
    return readFrom(link, form, read, null);
}

// Whether something in it has a planned release, and whether that can fail or needs the loop.
export function endsPlanned(link: Link, id: ClosureId): boolean {
    return link.layout.environments.convention(id).planned;
}

export function endsLooped(link: Link, id: ClosureId): boolean {
    return link.layout.environments.convention(id).looped;
}

export function endsThrowing(link: Link, id: ClosureId): boolean {
    return link.layout.environments.convention(id).throwing;
}

// The same end of a block in a dispatch branch and at a known release.
export function endObject(link: mut<Link>, id: ClosureId, object: ExpressionId, loop: ExpressionId | null): Statement {
    const form = boxedEnvironment(link, id);
    const value = applied(link, runtimeTakeobject, form, object);
    if (!endsPlanned(link, id)) {
        return new Evaluate(value, false);
    }
    if (loop === null || !endsLooped(link, id)) {
        return new Evaluate(method0(link.tree, value, releaseName), true);
    }
    return new Evaluate(method1(link.tree, value, releaseName, loop), true);
}

// def release(deinit self): the captures with a planned release, the last one first.
function releasing(link: mut<Link>, id: ClosureId): Method {
    let endings = new Endings();
    let inputs = new IdList<Parameter>();
    const loop = endsLooped(link, id) ? loopParameter(link, inputs) : null;
    for (let position = captureCount(link, id); position > 0; position -= 1) {
        const slot = captureSlot(link, id, position - 1);
        const fieldType = slot.type;
        if (!slot.content.owned() || !link.layout.releasing.has(slot.type)) {
            continue;
        }
        const name = captureName(position - 1);
        if (link.layout.environments.kept(id, position - 1)) {
            const self = link.tree.addExpression(receiver);
            const field = member(link.tree, self, name);
            const present = method0(link.tree, field, "there");
            const value = method0(link.tree, field, "take");
            const end = ending(link, fieldType, value, loop);
            let inside = new IdList<Statement>();
            inside.append(link.tree.addStatement(end));
            const guard = new If(present, link.tree.block(inside), null);
            const fails = link.layout.releasing.throws(fieldType);
            endings.add(link, guard, fails);
        } else {
            endings.endField(link, name, false, fieldType, loop);
        }
    }
    const statements = endings.finish(link);
    const body = link.tree.block(statements);
    const error = endsThrowing(link, id) ? link.runtimeType(runtimeFailure) : null;
    const parameters = link.tree.parameters.run(inputs);
    return new Method(
        releaseName,
        conventionEnd,
        null,
        new Routine(parameters, new Outcome(null, error), body, false, null),
    );
}

// The struct with a field for each capture.
export function writeEnvironment(link: mut<Link>, id: ClosureId): void {
    let rows = new IdList<StructField>();
    link.inside = true;
    for (let position: uint32 = 0; position < captureCount(link, id); position += 1) {
        const slot = captureSlot(link, id, position);
        const fieldType = slot.type;
        const mode = slot.content;
        const type = contentType(link, fieldType, mode);
        const tracked = mode.owned() && link.layout.environments.kept(id, position);
        const form = tracked ? storeType(link, type, true) : type;
        rows.append(link.tree.fields.add(new StructField(captureName(position), form)));
    }
    link.inside = false;
    const binding = link.environment(id);
    let methods = new IdList<Method>();
    const planned = endsPlanned(link, id);
    if (planned) {
        const method = releasing(link, id);
        methods.append(link.tree.methods.add(method));
    }
    const mutableLoans = lends(link, id, true);
    const form = new StructForm(
        lends(link, id, false),
        protocolChanges(link, mutableLoans),
        copyNever,
        planned ? new StructEnd(null, null, null) : null,
        null,
    );
    const fields = link.tree.fields.run(rows);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, fields, functions, null));
}

export function environmentPointer(link: mut<Link>, id: ClosureId): Id<Type> {
    const target = environmentType(link, id);
    return pointerTo(link, target, true);
}

// The environment as an input of the function, and as a field of its frame.
export const capturedName = "captured";

// A frame keeps the address of its environment.
export function keepsAddress(link: Link, id: ClosureId): boolean {
    return needsFrame(link.layout.selected.body(link.layout.bodies.closure(id), new Host()));
}

// def sorted_closure(mut captured: SortedCaptures[_], left: UInt32, right: UInt32)
export function capturedInput(link: mut<Link>, id: ClosureId, extra: mut<IdList<Parameter>>): ExpressionId {
    const given = link.tree.bindings.add(new Binding(capturedName));
    if (keepsAddress(link, id)) {
        const pointer = environmentPointer(link, id);
        extra.append(link.tree.parameters.add(new Parameter(conventionRead, given, pointer)));
        const address = reference(link.tree, given);
        return load(link.tree, address, true);
    }
    const type = environmentType(link, id);
    const form = openInput(link, type);
    extra.append(link.tree.parameters.add(new Parameter(conventionChange, given, form)));
    return reference(link.tree, given);
}

// The environment as the argument of the arrow.
export function capturedArgument(link: mut<Link>, id: ClosureId, environment: ExpressionId): ExpressionId {
    return keepsAddress(link, id) ? holding(link, environment, heldChange) : environment;
}

// The end of the captures of an arrow that is only called. Null where Mojo ends them by itself.
export function endEnvironment(
    link: mut<Link>,
    id: ClosureId,
    value: ExpressionId,
    loop: ExpressionId | null,
): Statement | null {
    if (captureCount(link, id) === 0 || !endsPlanned(link, id)) {
        return null;
    }
    if (loop === null || !endsLooped(link, id)) {
        return new Evaluate(method0(link.tree, value, releaseName), true);
    }
    return new Evaluate(method1(link.tree, value, releaseName, loop), true);
}
