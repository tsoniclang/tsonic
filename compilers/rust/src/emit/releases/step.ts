import { job } from "./work.js";
import { Forms, contentType } from "../types/typing.js";
import { zeros, Uint32Vector } from "@base/identity/uint32-vector";
import type { IdList } from "@base/identity/list";
import { Cleanup, FieldPart } from "@core/storage/layout";
import { is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { fieldName } from "../../layout/class.js";
import type { Layout } from "../../layout/layout.js";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import { kindCallable, kindInterface, kindList } from "@types/domains/domains";
import { optionalPayload } from "@program/types/type-contents";
import { Field, Receiver } from "../../tree/expression.js";
import { Attempt, Defer, Destroy, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";

// Language parts come first. The remaining fields have only storage
// work, which can still include a recursive allocation below a wrapper.
export function schedule(
    tree: mut<Tree>,
    program: Program,
    layout: Layout,
    type: TypeId,
    out: mut<IdList<Statement>>,
): boolean {
    const fields = program.fieldsOf(type);
    if (fields === null) {
        return false;
    }
    const cleanup = program.cleanup(type);
    let used = zeros(fields.count);
    let order = new Uint32Vector(0xffff_ffff);
    if (is<Cleanup>(cleanup)) {
        for (let i: uint32 = 0; i < cleanup.parts.count; i += 1) {
            const part = program.part(program.at(cleanup.parts, i));
            if (!is<FieldPart>(part)) {
                return false;
            }
            used.replace(part.position, 1);
            order.append(part.position);
        }
    }
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        if (used.at(i) === 0) {
            order.append(i);
        }
    }

    // Direct calls consume in order. The work stack takes owners in reverse.
    const group = layout.releasing.group(type);
    const receiver = tree.expressions.add(new Receiver(false));
    for (let i: uint32 = 0; i < order.count(); i += 1) {
        const at = order.at(group === null ? i : order.count() - 1 - i);
        const field = program.field(program.at(fields, at));
        const end = field.content.owned() && layout.ends(field.type);
        const fails = layout.releasing.throws(field.type);
        const executor = end && layout.releaseExecutor(field.type) !== null;
        if (group !== null) {
            const child = layout.releasing.group(field.type);
            const visit = child !== null && child === group;
            const method = !end ? "native" : visit ? "visit" : fails ? "attempt" : "release";
            const fieldType = contentType(tree, new Forms(program, layout), field.type, field.content, false);
            if (fieldType === null) {
                return false;
            }
            const queue = tree.queues.group(group, layout.releaseExecutor(type));
            const action = executor && !visit ? (fails ? "attempt_with" : "release_with") : method;
            const item = job(tree, queue, fieldType, action);
            const name = fieldName(program, layout.fields, type, at);
            out.append(tree.addStatement(new Defer(name, item), false));
        } else if (end) {
            const value = tree.expressions.add(new Field(receiver, fieldName(program, layout.fields, type, at)));
            out.append(
                tree.addStatement(
                    fails ? new Attempt(value, false, executor) : new Destroy(value, false, executor),
                    false,
                ),
            );
        }
    }
    return true;
}

// An erased environment or interface may require a Step implementation
// for its payload, even when the concrete owner could descend on its own.
function erasedOwner(program: Program, layout: Layout, type: TypeId): boolean {
    const parents = layout.selection.facts.contents.owned();
    for (let at = parents.first(type.position); at !== 0; at = parents.next(at)) {
        const owner = new Id<TypeRow>(parents.target(at));
        const kind = program.types.kind(owner);
        if (kind.same(kindCallable) || kind.same(kindInterface)) {
            return true;
        }
    }
    return false;
}

export function descendingField(program: Program, layout: Layout, type: TypeId): uint32 | null {
    const fields = program.fieldsOf(type);
    const group = layout.releasing.group(type);
    if (fields === null || group === null || erasedOwner(program, layout, type)) {
        return null;
    }
    let selected: uint32 | null = null;
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = program.field(program.at(fields, i));
        if (!field.content.owned()) {
            return null;
        }
        if (layout.bitwise(field.type) && !layout.ends(field.type)) {
            continue;
        }
        const child = layout.releasing.group(field.type);
        if (child === null || child !== group || selected !== null) {
            return null;
        }
        if (erasedOwner(program, layout, field.type)) {
            return null;
        }
        if (program.types.kind(field.type).same(kindList)) {
            if (!program.types.argument(field.type, 0).same(type)) {
                return null;
            }
        } else {
            const payload = optionalPayload(program, field.type);
            if (payload === null || !payload.same(type) || !layout.boxes.has(type)) {
                return null;
            }
        }
        selected = i;
    }
    return selected;
}
