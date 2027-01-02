/** [lld]
 * A mixed background operation has both an ordinary exit and a task handoff.
 * A closed task keeps the operation but has already transferred the value.
 * It cannot supply the unchanged proof of the two alternatives.
 * Gather the terms of an evaluation from its operand proof before closing the body.
 * Include type questions, surviving constants, required owners, the actual arguments of
 * calls even when erased from their signatures, and inputs of nested operands once.
 * Keep only open terms. Do not use a closed instance as a sample.
 * A call and a store can both end a value behind a loan. Join at the operation
 * of the whole template, by path, statement or expression, phase and ordinal.
 * Exclude inserted conversions. For a store join the old place's duty, using
 * its known view for the duty and its place type for the failure decision.
 * Compare those duties before reusing any one member. Translate the resulting
 * obligation to the written place for verification, independently of its root slot.
 * Group by source declaration before a target is known. The whole checked template supplies
 * the written body and every arrow. Each closed verification supplies exactly its own evidence.
 *
 * Begin with template.whole. Keep both feasible sides under their own evidence. A condition on a
 * number stays with both sides and is open. Never begin with the body of an application, because
 * Decisions.term and Selection.part dropped sides there. Those closed bodies remain the evidence for
 * demand, execution, effects and findings: a call in a side that no application reaches demands nothing.
 *
 * A quotation, prepared view or retargeted call without direct correspondence stays outside this proof.
 * For matching bodies, use the form, the path and the slot or expression in the whole template.
 * Distinct slots of the same type can have different duties. Translate the marks to local numbers
 * only when applying them to the body that verification reads.
 * For each open slot take the strongest duty of the members in order:
 * no work, physical storage, a total end, an end that can fail. A proof
 * without physical storage work cannot represent a member that has it.
 *
 * For each written invocation take whether a member can fail or wait there, including a direct
 * call with an open receiver. Separately join failures of elements released by a shortening
 * operation, even when the collection itself is lent. The failure belongs to the release
 * action and its remaining suffix, never to the bounds check or to the call itself. For each run-time
 * check take the strictest of proven, only in tests and always, for every profile of the build. Do this by the place in the source and the step there,
 * in the function and in every arrow. An arrow has the path of the template, mapped to its number in each
 * application. An arrow or a call on a side that no member reaches stays in the form. Use the ways of the
 * template of the called definition there, and form no application.
 *
 * Verify the function and its arrows with these marks in the ordinary checker. The marks are the question
 * and no proof. If one member has every site with equal checks, effects and mapping, its own proof is the form and nothing is
 * verified again. A call replaced by arithmetic or string joining cannot stand for the written call, even when its points agree.
 * A machine call whose receiver type was substituted cannot stand for
 * its open operation. Preserve the checked storage and element type even
 * when no use of the result mentions it.
 * A retained test must have its declared view and original question.
 * Specialization can change the arms even without erasing a statement.
 * A closed calculation, number or type identity has already replaced
 * its open operand or operator and cannot supply this proof. Use the unspecialized
 * expression and its original evaluation point. Verify once for each form, never for each caller.
 * When the joined proof survives verification, publish its named literals
 * from the final proof table. Ordinary literals enter the program constant
 * table once. Do not copy a callable until its target has been translated.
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
import type { PairIndex } from "../../base/identity/pair-index.js";
import type { Constant } from "../../core/storage/constant.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { Effects } from "../../verify/effects/effects.js";
import type { Facts, Group, Pending } from "../applications/pending.js";

export class Forms {
    /** [lld] Gather duties and index the application and arrow paths before taking the groups.
     * Retain no borrow of the pending bodies after gathering. */
    constructor(
        pending: Pending,
        facts: Facts,
        effects: Effects,
        constants: Arena<Constant>,
        proof: Proof,
        symbolic: Demand,
        proofOf: mut<PairIndex>,
    ) {
        design();
    }

    /** [lld] Only after the individual applications and their obligations succeed, verify each
     * missing form once in the symbolic scope. Publish its proof without retaining the verifier. */
    verify(
        closed: Facts,
        proof: Proof,
        symbolic: Demand,
        stamps: mut<BodyStamps>,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    count(): uint32 {
        design();
    }

    /** [lld] The function and its arrows with the marks, to be checked. Null if a member has them all. */
    joined(closed: Facts, proof: Proof, symbolic: Demand, form: uint32, stamps: mut<BodyStamps>): Group | null {
        design();
    }

    /** [lld] The member whose own proof is the form, or null. */
    complete(form: uint32): uint32 | null {
        design();
    }
}
