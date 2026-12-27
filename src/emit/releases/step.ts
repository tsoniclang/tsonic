import type { Releasing } from "@program/targets/releasing";
import { IdList } from "@base/identity/list";
import { zeros } from "@base/identity/uint32-vector";
import { Cleanup, FieldPart } from "@core/storage/layout";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { TypeId } from "@types/rows/type-rows";
import { Defer, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";

// The last address queued is visited first. Fields with only native
// storage stay live until every planned language action has finished.
export function schedule(tree: mut<Tree>, program: Program, layout: Layout, type: TypeId, out: mut<IdList<Statement>>): boolean {
    const releases: borrow<Releasing> = layout.releasing;
    const group = releases.group(type);
    const fields = program.fieldsOf(type);
    const cleanup = program.cleanup(type);
    if (group === null || fields === null) return false;
    let used = zeros(fields.count);
    let parts = new IdList<Statement>();
    const count: uint32 = is<Cleanup>(cleanup) ? cleanup.parts.count : 0;
    for (let i = count; i !== 0; i -= 1) {
        if (!is<Cleanup>(cleanup)) return false;
        const part = program.part(program.at(cleanup.parts, i - 1));
        if (!is<FieldPart>(part)) return false;
        used.replace(part.position, 1);
        const child = releases.group(part.type);
        const recursive = child !== null && child === group;
        const method = !layout.ends(part.type) ? "native" : recursive ? "visit" : releases.throws(part.type) ? "attempt" : "release";
        parts.append(tree.addStatement(new Defer(part.position, method)));
    }
    for (let i = fields.count; i !== 0; i -= 1) {
        if (used.at(i - 1) !== 0) continue;
        // A plain field can close a Rust storage cycle even when there
        // is no language cleanup for it. Never recurse through a loan.
        const field = program.field(program.at(fields, i - 1));
        const child = releases.group(field.type);
        const visit = field.content.owned() && layout.ends(field.type) && child !== null && child === group;
        out.append(tree.addStatement(new Defer(i - 1, visit ? "visit" : "native")));
    }
    for (let i: uint32 = 0; i < parts.count(); i += 1) out.append(parts.at(i));
    return true;
}
