/** [lld]
 * Prove each alternative of a definition before a target is known. These proof groups give no
 * permission to emit another body. Only needs/groups.ts determines which applications share output.
 * Group the applications by declaration and by the choices that removed statements, in the function and
 * in its arrows. A number or the identity of a type makes no group. A single application is a group too.
 *
 * Begin with template.whole. Take out only the sides that a compile-time choice removed. A condition on a
 * number stays with both sides and is open. Never begin with the body of an application, because
 * Decisions.term and Selection.part dropped sides there. Those closed bodies remain the evidence for
 * demand, execution, effects and findings: a call in a side that no application reaches demands nothing.
 *
 * A quotation, prepared view or retargeted call without direct correspondence stays outside this proof.
 * For matching bodies, use the form, the path and the slot or expression in the whole template.
 * Distinct slots of the same type can have different duties. Translate the marks to local numbers
 * only when applying them to the body that verification reads.
 * For each open slot take the strongest duty of the members: no work, a total end, an end that can fail.
 * For each call through a requirement take whether a member can fail or wait there. For each run-time
 * check take the strictest of proven, only in tests and always, for every profile of the build. Do this by the place in the source and the step there,
 * in the function and in every arrow. An arrow has the path of the template, mapped to its number in each
 * application. An arrow or a call on a side that no member reaches stays in the form. Use the ways of the
 * template of the called definition there, and form no application.
 *
 * Verify the function and its arrows with these marks in the ordinary checker. The marks are the question
 * and no proof. If one member has every site with equal checks, effects and mapping, its own proof is the form and nothing is
 * verified again. Verify once for each form, never for each caller.
 * Use the declaration identity across reconstructions of the same template. A fresh occurrence stamp
 * identifies a tree and cannot identify a declaration. Never change a closed application.
 */
import type { Reports } from "../../diagnostics/reports.js";
import type { ProgramRows } from "../rows/program.js";
import type { Proof } from "./templates.js";
import type { Demand } from "../applications/demand.js";
import { design } from "../../design.js";
import type { Arena } from "../../base/identity/arena.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import type { Constant } from "../../core/storage/constant.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { Effects } from "../../verify/effects/effects.js";
import type { Facts, Group, Pending } from "../applications/pending.js";

export class Forms {
    constructor(
        pending: Pending,
        facts: Facts,
        effects: Effects,
        constants: Arena<Constant>,
        proof: Proof,
        symbolic: Demand,
    ) {
        design();
    }

    /** [lld] Verify each missing form once in the symbolic scope. Publish the proof and the path
     * correspondence for every member, without retaining the demands or the verifier. */
    verify(stamps: mut<BodyStamps>, rows: mut<ProgramRows>, reports: mut<Reports>): boolean {
        design();
    }

    count(): uint32 {
        design();
    }

    /** [lld] The function and its arrows with the marks, to be checked. Null if a member has them all. */
    joined(form: uint32, stamps: mut<BodyStamps>, reports: mut<Reports>): Group | null {
        design();
    }

    /** [lld] The member whose own proof is the form, or null. */
    complete(form: uint32): uint32 | null {
        design();
    }
}
