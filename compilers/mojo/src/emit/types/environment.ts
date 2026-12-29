import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Body } from "@core/bodies/body";
import type { ValueTarget } from "@core/operations/call";
import type { ClosureId, ClosureKey, InstanceKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import type { FunctionEnd } from "@core/bodies/verified";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { releaseName } from "../../layout/view.js";
import { concat, decimal } from "../../platform/format.js";
import { runtimeFailure, runtimeTakeobject } from "../../runtime/catalog.js";
import { receiver } from "../../tree/expression.js";
import { Binding } from "../../tree/binding.js";
import { copyNever, Method, StructEnd, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, type Statement } from "../../tree/statement.js";
import { Parameter, conventionEnd, conventionRead, Outcome, Type } from "../../tree/type.js";
import { applied } from "../adapters/apply.js";
import { endField, ending, Endings } from "../releases/ending.js";
import { type ExpressionId, load, member, method0, method1, reference } from "../frame/expression.js";
import { behind, type Frame, heldAs } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import type { Source } from "../frame/source.js";
import { changesLoans, contentType, loopParameter, origin, pointerTo, readsLoans, storeType } from "./typing.js";

export const objectName = "object";
const provedName = "release_known";

// The same capture position names a field at construction, on access and at release.
export function captureName(position: uint32): string {
    return concat("capture_", decimal(position));
}

export function captureSlot(program: Program, id: ClosureId, position: uint32): Slot {
    const body: borrow<Body> = program.closure(id).code.body;
    return body.slot(body.at<Slot>(body.captures, position));
}

export function captureCount(program: Program, id: ClosureId): uint32 {
    return program.closure(id).code.body.captures.count;
}

// The loan just names a place and the direct call needs no environment from it.
export function nameOnly(source: Source, target: ValueTarget): boolean {
    const value = target.callee;
    if (!is<Id<Slot>>(value) || source.named(value) === null) {
        return false;
    }
    const body = target.known;
    return is<Id<InstanceKey>>(body) || (is<Id<ClosureKey>>(body) && captureCount(source.program, body) === 0);
}

// Whether the struct has a parameter for loans for reading, or for change.
export function lends(link: Link, id: ClosureId, change: boolean): boolean {
    for (let position: uint32 = 0; position < captureCount(link.program, id); position += 1) {
        const slot = captureSlot(link.program, id, position);
        if (!slot.content.owned() && slot.content.mutable() === change) {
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
    for (let position: uint32 = 0; position < captureCount(link.program, id); position += 1) {
        const slot = captureSlot(link.program, id, position);
        if (slot.content.owned() && link.layout.releasing.has(slot.type)) {
            return true;
        }
    }
    return false;
}

export function endsLooped(link: Link, id: ClosureId): boolean {
    for (let position: uint32 = 0; position < captureCount(link.program, id); position += 1) {
        const slot = captureSlot(link.program, id, position);
        if (slot.content.owned() && link.layout.releasing.has(slot.type) && link.layout.releaseLooped(slot.type)) {
            return true;
        }
    }
    return false;
}

export function endsThrowing(link: Link, id: ClosureId): boolean {
    for (let position: uint32 = 0; position < captureCount(link.program, id); position += 1) {
        const slot = captureSlot(link.program, id, position);
        if (slot.content.owned() && link.layout.releasing.throws(slot.type)) {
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

export function endKnown(link: mut<Link>, end: FunctionEnd, value: ExpressionId, loop: ExpressionId | null): Statement {
    const id = end.closure;
    if (id === null || !link.layout.environments.block(id)) {
        return new Evaluate(value, false);
    }
    const object = member(link.tree, value, objectName);
    return endObject(link, id, object, loop, true);
}

// def release(deinit self): the captures with a planned release, the last one first.
function releasing(link: mut<Link>, id: ClosureId, proved: boolean): Method {
    let endings = new Endings();
    let inputs = new IdList<Parameter>();
    const loop = endsLooped(link, id) ? loopParameter(link, inputs) : null;
    for (let position = captureCount(link.program, id); position > 0; position -= 1) {
        const slot: Slot = captureSlot(link.program, id, position - 1);
        if (!slot.content.owned() || !link.layout.releasing.has(slot.type)) {
            continue;
        }
        const name = captureName(position - 1);
        const known =
            proved && link.layout.releasing.throws(slot.type)
                ? link.layout.environments.captured(link.program, link.layout.bodies, id, position - 1)
                : null;
        if (link.layout.environments.once(id)) {
            const self = link.tree.expressions.add(receiver);
            const field = member(link.tree, self, name);
            const present = method0(link.tree, field, "there");
            const value = method0(link.tree, field, "take");
            const end = known === null ? ending(link, slot.type, value, loop) : endKnown(link, known, value, loop);
            let inside = new IdList<Statement>();
            inside.append(link.tree.addStatement(end));
            const guard = new If(present, link.tree.block(inside), null);
            const fails = known === null && link.layout.releasing.throws(slot.type);
            endings.add(link, guard, fails);
        } else if (known === null) {
            endField(link, endings, name, slot.type, loop);
        } else {
            const self = link.tree.expressions.add(receiver);
            const place = member(link.tree, self, name);
            const statement = endKnown(link, known, place, loop);
            endings.add(link, statement, false);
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
export function writeEnvironment(link: mut<Link>, id: ClosureId): void {
    let rows = new IdList<StructField>();
    link.inside = true;
    for (let position: uint32 = 0; position < captureCount(link.program, id); position += 1) {
        const slot: Slot = captureSlot(link.program, id, position);
        const type = contentType(link, slot.type, slot.content);
        const tracked = slot.content.owned() && link.layout.environments.once(id);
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

// What a body uses for its captures: the fields behind a pointer to the environment.
export function settleCaptures(frame: mut<Frame>, source: Source, id: ClosureId, pointer: ExpressionId): void {
    for (let position: uint32 = 0; position < captureCount(source.program, id); position += 1) {
        const slot = source.code.body.at<Slot>(source.code.body.captures, position);
        const row = source.slot(slot);
        const all = load(frame.link.tree, pointer, true);
        const field = member(frame.link.tree, all, captureName(position));
        const held = heldAs(frame.link, row.type, row.content);
        if (row.content.owned() && frame.link.layout.environments.once(id)) {
            // A checked take empties the field. Release sees the same presence bit.
            frame.bindSpace(slot, field, held, true);
        } else {
            const place = behind(frame.link.tree, field, held);
            frame.settle(slot, place);
        }
    }
}

// Pointer[add_captures[…], MutUnsafeAnyOrigin]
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
