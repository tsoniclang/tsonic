import { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { absence, armName, unionName } from "../../layout/union.js";
import { Enumeration, Variant } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import { Forms, valueType } from "./typing.js";

export function variant(tree: mut<Tree>, program: Program, union: TypeId, layout: Layout): boolean {
    const forms = new Forms(program, layout);
    let releases = false;
    let arms = new IdList<Variant>();
    for (let i: uint32 = 0; i < program.types.memberCount(union); i += 1) {
        const arm = program.types.member(union, i);
        if (absence(program, arm)) continue;
        const type = valueType(tree, forms, arm);
        if (type === null) return false;
        const release = layout.releasing.has(arm);
        if (release) releases = true;
        arms.append(tree.variants.add(new Variant(armName(arm), type, release, layout.releasing.throws(arm))));
    }
    const run = tree.variants.run(arms);
    tree.items.add(new Enumeration(unionName(union), run, program.copies(union), releases, layout.releasing.throws(union)));
    return true;
}
