import { IdList } from "@base/identity/list";
import { move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
import { siteOf, unsupported, type Refusal } from "@program/targets/refusal";
import { structName } from "../../layout/class.js";
import { OutputStructs } from "../../selection/structs.js";
import { Struct } from "../../tree/item.js";
import { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { contentType } from "./typing.js";

export function emitTypes(program: Program, reach: Reach): Tree | Refusal {
    const structs = new OutputStructs(program, reach);
    let tree = new Tree();
    for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
        const type = structs.types.at(i);
        const layout = program.rows.classLayout(type);
        const site = layout === null ? null : siteOf(program, layout.origin);
        if (layout !== null && layout.form.external !== null) return unsupported("RUST", "external class", site);
        const cleanup = program.rows.cleanup(type);
        if (cleanup !== null && cleanup.hook !== null) return unsupported("RUST", "release hook", site);
        const fields = program.rows.fieldsOf(type);
        if (fields === null) return unsupported("RUST", "aggregate layout", site);
        let types = new IdList<Type>();
        for (let j: uint32 = 0; j < fields.count; j += 1) {
            const field = program.rows.fields.at(program.rows.pool.at(fields, j));
            const form = contentType(tree, program, field.type, field.content, false);
            if (form === null) return unsupported("RUST", "field type", site);
            types.append(tree.types.add(form));
        }
        const run = tree.types.run(types);
        tree.items.add(new Struct(structName(type), run, program.copies(type)));
    }
    return move(tree);
}
