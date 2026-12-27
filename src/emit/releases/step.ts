import { zeros, Uint32Vector } from "@base/identity/uint32-vector";
import type { IdList } from "@base/identity/list";
import { Cleanup, FieldPart } from "@core/storage/layout";
import { is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { localField } from "../../layout/class.js";
import type { Layout } from "../../layout/layout.js";
import type { TypeId } from "@types/rows/type-rows";
import { Field, Receiver } from "../../tree/expression.js";
import { Attempt, Defer, Destroy, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";

// Language parts come first. The remaining fields have only storage
// work, which can still include a recursive allocation below a wrapper.
export function schedule(tree: mut<Tree>, program: Program, layout: Layout, type: TypeId, out: mut<IdList<Statement>>): boolean {
    const fields = program.fieldsOf(type);
    if (fields === null) return false;
    const cleanup = program.cleanup(type);
    let used = zeros(fields.count);
    let order = new Uint32Vector(0xffff_ffff);
    if (is<Cleanup>(cleanup)) {
        for (let i: uint32 = 0; i < cleanup.parts.count; i += 1) {
            const part = program.part(program.at(cleanup.parts, i));
            if (!is<FieldPart>(part)) return false;
            used.replace(part.position, 1);
            order.append(part.position);
        }
    }
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        if (used.at(i) === 0) order.append(i);
    }

    // Direct calls consume in order. Step queues addresses in reverse.
    const group = layout.releasing.group(type);
    const receiver = tree.expressions.add(new Receiver(false));
    for (let i: uint32 = 0; i < order.count(); i += 1) {
        const at = order.at(group === null ? i : order.count() - 1 - i);
        const field = program.field(program.at(fields, at));
        const end = field.content.owned() && layout.ends(field.type);
        const fails = layout.releasing.throws(field.type);
        if (group !== null) {
            const child = layout.releasing.group(field.type);
            const visit = child !== null && child === group;
            const method = !end ? "native" : visit ? "visit" : fails ? "attempt" : "release";
            out.append(tree.addStatement(new Defer(at, method)));
        } else if (end) {
            const value = tree.expressions.add(new Field(receiver, localField(at)));
            out.append(tree.addStatement(fails ? new Attempt(value, false) : new Destroy(value, false)));
        }
    }
    return true;
}
