import type { Cleanup } from "@core/storage/layout";
import type { Reach } from "@program/targets/reach";
import { IdList } from "@base/identity/list";
import type { borrow, mut, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { absence, armName, loanName, unionName } from "../../layout/union.js";
import { CopyForm, Enumeration, LoanEnum, Variant } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import { Forms, armType, lentArm } from "./typing.js";

export function variant(tree: mut<Tree>, program: Program, union: TypeId, layout: Layout, reach: Reach): boolean {
    const forms = new Forms(program, layout);
    let releases = false;
    const group = layout.releasing.group(union);
    let loans = new IdList<Variant>();
    let arms = new IdList<Variant>();
    for (let i: uint32 = 0; i < program.types.memberCount(union); i += 1) {
        const arm = program.types.member(union, i);
        if (absence(program, arm)) continue;
        const type = armType(tree, forms, arm);
        if (type === null) return false;
        const lent = lentArm(tree, forms, arm);
        if (lent === null) return false;
        loans.append(tree.variants.add(new Variant(armName(arm), lent, false, false, false)));
        // A known arm can leave another hook outside the linked program.
        const cleanup: borrow<Cleanup | null> = program.rows.cleanup(arm);
        const hook = cleanup === null ? null : cleanup.hook;
        const release = layout.releasing.has(arm) && (hook === null || reach.instances.at(hook.position) !== 0);
        if (release) releases = true;
        const child = layout.releasing.group(arm);
        const recursive = group !== null && child !== null && child === group;
        arms.append(tree.variants.add(new Variant(armName(arm), type, release, release && layout.releasing.throws(arm), recursive)));
    }
    const run = tree.variants.run(arms);
    const borrowed = tree.variants.run(loans);
    tree.items.add(new LoanEnum(loanName(union), borrowed));
    tree.items.add(new Enumeration(unionName(union), run, new CopyForm(program.copies(union), layout.bitwise(union)), releases, layout.releasing.throws(union)));
    return true;
}
