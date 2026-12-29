import {
    runtimeLend,
    runtimeLendmut,
    runtimeNewobject,
    runtimeObjectof,
    runtimeFailure,
    runtimeTakeobject,
} from "../../runtime/catalog.js";
import { Error, type borrow, is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Host, type Binding as SelectedBinding, type SelectedBody } from "@program/targets/control/bodies";
import { type Expression, receiver } from "../../tree/expression.js";
import { runtimeCall, applied } from "../adapters/apply.js";
import {
    typeValue,
    invoke0,
    invoke,
    named,
    take,
    type ExpressionId,
    member,
    method0,
    method1,
    reference,
} from "../frame/expression.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ClosureId, ClosureKey } from "@core/storage/key";
import { releaseName } from "../../layout/view.js";
import { concat, decimal } from "../../platform/format.js";
import { Binding } from "../../tree/binding.js";
import { copyNever, Method, StructEnd, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, type Statement } from "../../tree/statement.js";
import { Parameter, conventionEnd, conventionRead, Outcome, Type } from "../../tree/type.js";
import { endField, ending, Endings } from "../releases/ending.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { changesLoans, contentType, loopParameter, origin, pointerTo, readsLoans, storeType } from "./typing.js";

export const objectName = "object";
const provedName = "release_known";

// The same capture position names a field at construction, on access and at release.
export function captureName(position: uint32): string {
    return concat("capture_", decimal(position));
}

export function captureSlot(link: Link, id: ClosureId, position: uint32): borrow<SelectedBinding, link> {
    const body = link.layout.selected.body(link.layout.bodies.closure(id), new Host());
    return body.binding(rowAt(body.signature.captures, position));
}
export function captureCount(link: Link, id: ClosureId): uint32 {
    return rowCount(link.layout.selected.body(link.layout.bodies.closure(id), new Host()).signature.captures);
}

// Whether the struct has a parameter for loans for reading, or for change.
export function lends(link: Link, id: ClosureId, change: boolean): boolean {
    for (let position: uint32 = 0; position < captureCount(link, id); position += 1) {
        const slot = captureSlot(link, id, position);
        if (!slot.mode.owned() && slot.mode.mutable() === change) {
            return true;
        }
        if (change ? changesLoans(link, slot.type) : readsLoans(link, slot.type)) {
            return true;
        }
    }
    return false;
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

// Whether something in it has a planned release, and whether that can fail or needs the loop.
export function endsPlanned(link: Link, id: ClosureId): boolean {
    for (let position: uint32 = 0; position < captureCount(link, id); position += 1) {
        const slot = captureSlot(link, id, position);
        if (slot.mode.owned() && link.layout.releasing.has(slot.type)) {
            return true;
        }
    }
    return false;
}

export function endsLooped(link: Link, id: ClosureId): boolean {
    for (let position: uint32 = 0; position < captureCount(link, id); position += 1) {
        const slot = captureSlot(link, id, position);
        if (slot.mode.owned() && link.layout.releasing.has(slot.type) && link.layout.releaseLooped(slot.type)) {
            return true;
        }
    }
    return false;
}

export function endsThrowing(link: Link, id: ClosureId): boolean {
    for (let position: uint32 = 0; position < captureCount(link, id); position += 1) {
        const slot = captureSlot(link, id, position);
        if (slot.mode.owned() && link.layout.releasing.throws(slot.type)) {
            return true;
        }
    }
    return false;
}

// The same end of a block in a dispatch branch and at a known release.
export function endObject(
    link: mut<Link>,
    id: ClosureId,
    object: ExpressionId,
    loop: ExpressionId | null,
    proved: boolean,
): Statement {
    const form = environmentType(link, id);
    const value = applied(link, runtimeTakeobject, form, object);
    if (!endsPlanned(link, id)) {
        return new Evaluate(value, false);
    }
    const method = proved && endsThrowing(link, id) ? provedName : releaseName;
    if (loop === null || !endsLooped(link, id)) {
        return new Evaluate(method0(link.tree, value, method), true);
    }
    return new Evaluate(method1(link.tree, value, method, loop), true);
}

// def release(deinit self): the captures with a planned release, the last one first.
function releasing(link: mut<Link>, id: ClosureId, proved: boolean): Method {
    let endings = new Endings();
    let inputs = new IdList<Parameter>();
    const loop = endsLooped(link, id) ? loopParameter(link, inputs) : null;
    for (let position = captureCount(link, id); position > 0; position -= 1) {
        const slot = captureSlot(link, id, position - 1);
        const fieldType = slot.type;
        if (!slot.mode.owned() || !link.layout.releasing.has(slot.type)) {
            continue;
        }
        const name = captureName(position - 1);
        if (link.layout.environments.needsEnd(id)) {
            const self = link.tree.expressions.add(receiver);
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
            endField(link, endings, name, fieldType, loop);
        }
    }
    const statements = endings.finish(link);
    const body = link.tree.block(statements);
    const error = !proved && endsThrowing(link, id) ? link.runtimeType(runtimeFailure) : null;
    const parameters = link.tree.parameters.run(inputs);
    return new Method(
        proved ? provedName : releaseName,
        conventionEnd,
        null,
        new Routine(parameters, new Outcome(null, error), body, false, null),
    );
}

// The struct with a field for each capture.
export function writeEnvironment(link: mut<Link>, body: SelectedBody): void {
    const id = body.id;
    if (!is<Id<ClosureKey>>(id)) {
        throw new Error("Expected closure environment");
    }
    let rows = new IdList<StructField>();
    link.inside = true;
    for (let position: uint32 = 0; position < captureCount(link, id); position += 1) {
        const slot = captureSlot(link, id, position);
        const fieldType = slot.type;
        const mode = slot.mode;
        const type = contentType(link, fieldType, mode);
        const tracked = mode.owned() && link.layout.environments.needsEnd(id);
        const form = tracked ? storeType(link, type, true) : type;
        rows.append(link.tree.fields.add(new StructField(captureName(position), form)));
    }
    link.inside = false;
    const binding = link.environment(id);
    let methods = new IdList<Method>();
    const planned = endsPlanned(link, id);
    if (planned) {
        const method = releasing(link, id, false);
        methods.append(link.tree.methods.add(method));
        if (link.layout.environments.needsEnd(id) && endsThrowing(link, id)) {
            const known = releasing(link, id, true);
            methods.append(link.tree.methods.add(known));
        }
    }
    const form = new StructForm(
        lends(link, id, false),
        lends(link, id, true),
        copyNever,
        planned ? new StructEnd(null, null) : null,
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

// The environment as an input of the function.
export function capturedInput(link: mut<Link>, id: ClosureId, extra: mut<IdList<Parameter>>): ExpressionId {
    const given = link.tree.bindings.add(new Binding("captured"));
    const form = environmentPointer(link, id);
    extra.append(link.tree.parameters.add(new Parameter(conventionRead, given, form)));
    return reference(link.tree, given);
}

export function settleCaptures(frame: mut<Frame>, id: ClosureId, values: IdList<Expression>): ExpressionId {
    let fields = new IdList<Expression>();
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        const row = captureSlot(frame.link, id, i);
        const fieldType = row.type;
        const mode = row.mode;
        let value = values.at(i);
        if (!mode.owned()) {
            value = runtimeCall(frame.link, mode.mutable() ? runtimeLendmut : runtimeLend, value);
        }
        if (mode.owned() && frame.link.layout.environments.needsEnd(id)) {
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
    const form = environmentType(frame.link, id);
    const make = typeValue(frame.link.tree, form);
    const environment = invoke(frame.link.tree, make, fields);
    if (frame.link.layout.environments.block(id)) {
        return runtimeCall(frame.link, runtimeNewobject, environment);
    }
    const local = frame.temporary(environment, false);
    return runtimeCall(frame.link, runtimeObjectof, local);
}
