import { type EndWork, ReleaseWork, NativeWork, VisitWork } from "../../tree/work.js";
import { structParameters, variantStorage } from "./generic.js";
import { releaseArguments, releaseParameters } from "./release.js";
import { job } from "../releases/work.js";
import { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { absence } from "../../layout/union.js";
import { CopyForm, Enumeration, LoanEnum, Variant } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import { Forms, armType, carriesAddress, lentArm } from "./typing.js";

export function variant(tree: mut<Tree>, program: Program, union: TypeId, layout: Layout): boolean {
    const forms = new Forms(program, layout);
    let releases = false;
    // The enum also serves the same union with or without null, and only one of the two may be released or be in a cycle.
    const partner = layout.partner(union);
    const group = layout.stepGroup(union) ?? layout.stepGroup(partner);
    const executor = layout.releaseExecutor(union) ?? layout.releaseExecutor(partner);
    let loans = new IdList<Variant>();
    let arms = new IdList<Variant>();
    for (let i: uint32 = 0; i < program.types.memberCount(union); i += 1) {
        const arm = program.types.member(union, i);
        if (absence(program, arm)) {
            continue;
        }
        const stored = armType(tree, forms, arm);
        if (stored === null) {
            return false;
        }
        const borrowedArm = lentArm(tree, forms, arm);
        if (borrowedArm === null) {
            return false;
        }
        const type = variantStorage(tree, forms, union, arm, stored);
        const lent = variantStorage(tree, forms, union, arm, borrowedArm);
        const name = layout.structs.unions.variant(program, union, arm);
        const alias = layout.structs.application(arm, true);
        if (alias !== null) {
            tree.usage.name(alias);
        }
        loans.append(tree.variants.add(new Variant(name, lent, false, false, false)));
        // A known arm can leave another hook outside the linked program.
        const release = layout.ends(arm);
        if (release) {
            releases = true;
        }
        const child = layout.stepGroup(arm);
        const recursive = release && group !== null && child !== null && child === group;
        let variant = new Variant(name, type, release, release && layout.releasing.throws(arm), recursive);
        variant.executor = release && layout.releaseExecutor(arm) !== null;
        if (group !== null) {
            const queue = tree.queues.group(group, executor);
            const method: EndWork = recursive
                ? new VisitWork()
                : release
                  ? new ReleaseWork(variant.fails, variant.executor)
                  : new NativeWork();
            variant.job = job(tree, queue, type, method);
        }
        arms.append(tree.variants.add(variant));
    }
    const run = tree.variants.run(arms);
    const borrowed = tree.variants.run(loans);
    let loan = new LoanEnum(layout.structs.unions.name(program, union, true), borrowed);
    const count: uint32 = layout.families.applied(union) ? layout.families.arity(program, union) : 0;
    const parameters = structParameters(tree, forms, union, count);
    loan.parameters = parameters;
    loan.lifetime = carriesAddress(forms, union);
    tree.items.add(loan);
    let enumeration = new Enumeration(
        layout.structs.unions.name(program, union, false),
        run,
        new CopyForm(program.implicit(union), layout.bitwise(union)),
        releases,
        layout.releasing.throws(union) || layout.releasing.throws(partner),
    );
    enumeration.parameters = parameters;
    if (count !== 0 && releases) {
        enumeration.releaseArguments = releaseArguments(tree, forms, union);
        enumeration.releaseParameters = releaseParameters(tree, forms, union);
    }
    enumeration.group = group;
    enumeration.lifetime = layout.lifetime(union);
    enumeration.executor = executor;
    tree.items.add(enumeration);
    return true;
}
