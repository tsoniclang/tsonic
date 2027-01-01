/** [lld]
 * Group published applications by template, non-type arguments and branch choices before
 * joining duties. Ignore singletons. With evidence and effects still available, collect
 * the maximum of no work, total end and fallible end per declared type in that group.
 * Any member can be selected as representative by a later refinement or ranking. A closed
 * proof with those requirements is sufficient. Only when the chosen member
 * lacks work, verify the form with the joined bounds in the ordinary checker.
 * Never change a closed application or use a target to construct proof steps.
 * Use the declaration identity across reconstructions of the same template.
 * A fresh occurrence stamp identifies a tree and cannot identify a declaration.
 * Join failures of direct static requirements at their expression positions, independently of the joined ends. Recheck exactly the missing duties and call outcomes. A member with every duty and route uses its ordinary proof.
 */
import { design } from "../../design.js";
import type { Arena } from "../../base/identity/arena.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import type { Constant } from "../../core/storage/constant.js";
import type { mut } from "../../platform/core.js";
import type { Effects } from "../../verify/effects/effects.js";
import type { Facts, Group, Pending } from "../applications/pending.js";

export class Forms {
    constructor(pending: Pending, facts: Facts, effects: Effects, constants: Arena<Constant>) {
        design();
    }

    additional(group: Group, stamps: mut<BodyStamps>): Group | null {
        design();
    }
}
