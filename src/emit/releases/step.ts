import { IdList } from "@base/identity/list";
import { zeros } from "@base/identity/uint32-vector";
import { type Cleanup, FieldPart } from "@core/storage/layout";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Releasing } from "@program/targets/releasing";
import type { TypeId } from "@types/rows/type-rows";
import { Defer, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";

// The last address queued is visited first. Fields with only native
// storage stay live until every planned language action has finished.
export function schedule(tree: mut<Tree>, program: Program, releases: Releasing, type: TypeId, out: mut<IdList<Statement>>): boolean {
    const group = releases.group(type);
    const fields = program.rows.fieldsOf(type);
    const cleanup: borrow<Cleanup | null> = program.rows.cleanup(type);
    if (group === null || fields === null) return false;
    let used = zeros(fields.count);
    let parts = new IdList<Statement>();
    const count: uint32 = cleanup === null ? 0 : cleanup.parts.count;
    for (let i = count; i !== 0; i -= 1) {
        if (cleanup === null) return false;
        const part = program.rows.parts.at(program.rows.pool.at(cleanup.parts, i - 1));
        if (!is<FieldPart>(part)) return false;
        used.replace(part.position, 1);
        const child = releases.group(part.type);
        const recursive = child !== null && child === group;
        const method = recursive ? "visit" : releases.throws(part.type) ? "attempt" : releases.has(part.type) ? "release" : "native";
        parts.append(tree.addStatement(new Defer(part.position, method)));
    }
    for (let i = fields.count; i !== 0; i -= 1) {
        if (used.at(i - 1) !== 0) continue;
        // A plain field can close a Rust storage cycle even when there
        // is no language cleanup for it. Never recurse through a loan.
        const field = program.rows.fields.at(program.rows.pool.at(fields, i - 1));
        const child = releases.group(field.type);
        const visit = field.content.owned() && child !== null && child === group;
        out.append(tree.addStatement(new Defer(i - 1, visit ? "visit" : "native")));
    }
    for (let i: uint32 = 0; i < parts.count(); i += 1) out.append(parts.at(i));
    return true;
}
