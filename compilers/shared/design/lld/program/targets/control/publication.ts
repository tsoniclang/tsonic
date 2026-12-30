/** [lld]
 * Preserve each staged pattern delivery and its checked destination together.
 * Close a selected body's executable rows over the verified facts.
 * Only Selection.body and the four reads on SelectedBody expose those rows.
 */

import { design } from "../../../design.js";
import type { StorageUses } from "../selection/storage.js";
import type { ReadyTasks } from "../selection/ready.js";
import type { Suppliers } from "../selection/suppliers.js";
import type { TaskFields } from "../selection/task-fields.js";
import type { SelectionIssue } from "../selection/facts.js";
import type { SelectedBody } from "./bodies.js";
import type { Observations } from "./observations.js";

/** [lld]
 * Before exposing a body, reject any lost or multiply assigned observable
 * transition at its source site. No writer reconstructs a proof-only exit.
 * Reject an unresolved operand access at the source site of its expression.
 * Keep the pre-handoff bounds check on its call and the actual computation
 * on its scalar. An explicit cast uses its operand handoff. Validate
 * implicit conversions at their individual inputs before a shared handoff.
 * Check a coalescing join against the actual present payload and the
 * bound Widen. Reject a missing required conversion at its source site.
 * Removing or restoring absence alone preserves the present payload.
 * For a widened payload require the matching Cast in the present arm.
 * The writer chooses the representation of that conversion.
 * Reject missing storage for an end or an installation at the affected binding before publishing the body.
 * An update uses the selected old snapshot if needed, before its right use.
 * Publish Store.previous with its observation and the exact first input
 * binding in the selected owner. Never repeat the destination read.
 * Map the count and skipped homes with the other pattern bindings. Preserve
 * each switch arm’s closed constants in label order alongside its predicates.
 * For each constant arm, relocate the statement points of that arm and
 * append the phases of its key expressions and all their operands. Walk
 * expressionInputs iteratively, starting only at these keys. Preserve
 * the predicates for targets that emit the comparisons themselves.
 * Bind the existing statement and expression alternatives in place order.
 * On Protected, publish Departures.leavesFinalizer for its own finalizer
 * sequence. A writer can choose a native finally at the protected statement
 * without walking its children. FinalizeAt.context still selects the
 * incoming transfer and does not decide whether the finalizer can leave.
 * Summarize offers once per selected body in child-before-parent order.
 * Count an Offer exactly when its waiting.point event is reachable in
 * some context. Entry alone can precede an operand that never completes.
 * Include the ordinary Offer inside a delegated traversal. A wait, a
 * traversal request and an offer in another routine contribute nothing.
 * At each Protected publish the separate answers for body, handler.body
 * and finalizer. An absent child gives false. Propagate their disjunction
 * to the enclosing statement, without following continuation edges.
 * Require the original selected location on Store.place and Update.place.
 * Preserve all selected indices before an abrupt right operand. A writer
 * never infers a destination from a read or a later installation.
 * Map Read.acquire, Projection.acquire and Coalesce.acquire to their
 * exact selected Acquire events. Coalesce.acquire belongs only to the
 * present arm, after testing the single observation of the left operand.
 * Check owner, occurrence and phase. Require every selected Acquire to
 * be named by its responsible operation or operand edge. Reject an
 * unnamed acquisition before a writer can read the selected body.
 * An acquisition that moves a value before the parent's observation must
 * remain visible even when no temporary is needed. Reject a lost or
 * repeated acquisition. Never substitute observation or handoff for it.
 * Publish ArmInstalls on Conditional, ShortCircuit and Coalesce.
 * Require the two named writes, when present, to be distinct Install
 * events of this expression for the corresponding predicate answers.
 * Preserve null for a missing result slot or a nonreturning arm.
 * Check FieldGroup.parts against the matched Unpack outputs in order
 * and translate all of them to selected bindings, including a replaced
 * field with no initializer. A lent spread has no outputs. A surviving
 * projection uses its source layout position in this same list.
 * For a suspending Task publish the last straight boundary that every
 * continuing activation reaches before it can suspend. Follow evaluation
 * order through scopes and operands. Pass a complete control statement
 * or decision when no reached operation inside can suspend. Include all
 * its reached branches, loop rounds, handlers and finalizers in the
 * input-use proof. Stop before the first possible wait on the straight
 * path or the first control region or decision enclosing a possible
 * suspension. Do not split a loop at a particular iteration.
 * In f(g(p), await h(), k()) run g(p) and h() before the boundary. In
 * const n = p.x followed by if (flag) await h(), stop after n, before
 * the branch. Never take a boundary from one arm alone. Check remaining
 * verified uses including through backing places. An independent copy
 * does not extend the input loan. Leave the boundary absent if the
 * continuation still requires any non-static input.
 * Substitute Use, Invocation, Suspension and ItemDelivery for their private inputs. Carry
 * each point and reference into the selected owner, including decisions,
 * Prefix effects inside their operand, spread installations, fallthrough,
 * traversal and loop destinations. Publish Loop.exhausted with the
 * surviving test. Its false edge reaches that Leave before onBreak.
 * For a traversal the request owns the exhausted outcome even when it
 * suspends. Traversal.exhausted names the subsequent Leave.
 * Keep the closed definition and actuals,
 * early producer close, exact signature, receiver, captures, form, sites and
 * verified cost. For a borrowed result, publish the closed StorageUses
 * loan requirements of the body's result node on its signature. Include
 * demands through all selected callers without rescanning calls. The same
 * definition in a different selection may have different requirements.
 * Publish canSuspend from the reachable possible suspensions
 * in Departures. Transfer the complete ordered binding table once, without
 * duplicating its rows for lookup or storage planning.
 * Publish Signature.homes from actual entry initializations, including
 * an input used only after a wait. Check both stamps and a single
 * initialization per destination. Do not infer pairs from names or types.
 * Require the source save to identify the actual owner for every owned
 * Traversal.source, including a delegated producer. Check the binding
 * filled at acquisition against requests and any source cleanup, including
 * a general end after break or suspended close without a closing child.
 * For Cursor require the source save and an advance receiver whose place
 * has that binding as root and an empty path. Keep its backing through
 * the last request and cursor cleanup. Never synthesize a second cursor.
 * For each pause in an active traversal, retain the acquired source or
 * supported view for every continuation that needs another request,
 * an item loan or cleanup. For an element or scalar traversal retain
 * its protocol index while progress is needed. Include each required
 * binding in Resumption.live for the corresponding case, including
 * enclosing traversals. A cursor or producer carries its own progress.
 * Never infer liveness from Traversal.waiting alone. A body may offer
 * or wait even when its request is synchronous.
 * Compute Storage.directCallOnly across every reachable use of a local
 * closure, including nested bodies. Reject the optimization on uncertainty.
 * Publish Signature.captures from the body in capture order. For each
 * selected closure the corresponding bindings agree in type and mode
 * with Selection.environment. Read the ClosureId in FunctionValue.functionId for that
 * signature at construction even if no body runs in this domain. When the
 * selected closure convention retains an environment, publish its one
 * implicit Environment using the same binding table as the executor.
 * Use the selected callable type and root scope for this carrier. Do not
 * give it ownership of the captures a second time. A fixed device supplier
 * names its own layout and does not imply a host environment pointer.
 *
 * For a host with kernel bindings, index the selected launches by host
 * instance, linked call and input once. Publish a Submissions table only at
 * a submitting call. Map each formal through the same input correspondence
 * as Invocation.suppliers. Preserve position zero and null ordinary inputs.
 * Resolve a bound host callee or function value through the selected host
 * instance's choices and hostNumber. Put Forward on the expression that
 * selects the helper, never on an unrelated use of the same declaration.
 * An unresolved required destination or conflicting choice stops publication.
 *
 * For each device has and fail call, bind the last written input as a
 * Literal of the checked text constant. Preserve its site, order, events
 * and the other uses of the same name. Only that input receives this
 * substitution, including for a module constant or an unchanged local.
 *
 * On a device resolve each function capture from this instance's binding
 * environment at the original capture position. Publish its DeviceSupplier
 * on that Binding before any use. Preserve the environment for a function
 * passed but never called. Its invocation is null. An actual call requires
 * the matching device number. No writer follows slots or infers demand.
 *
 * For the first certain ordinary loss follow possible selected starts and
 * their ordered work, including displacement of an owned pending result.
 * Exclude close and raising departures and skip unproved guarded releases.
 * Follow mandatory owned fields through types with ordinary structural ends.
 * A nullable link, partial remainder or custom hook alone proves no loss.
 * Preserve the losing site and the field name and declaration or unique
 * creation site. Retain no target-specific refusal or diagnostic wording.
 *
 * Check each possible path from its named executable points, through all
 * applicable outcome contexts and cleanup successors, against the verified
 * steps. Each required effect must be reachable exactly once on that path,
 * including EndValue, EndRange, EndOffer, release of owner storage, Install,
 * Invoke and every check that can fail. ProofOnly may own none of these.
 * Enter scope ends from Sequence.fallthrough on normal exit or from the
 * named departure on early exit. Preserve failure work and displaced
 * payloads. An omitted, repeated or unnamed effect is a located SelectionIssue.
 *
 * Require matching owner, role, type, child order, local effects and complete
 * Departures for every retained phase. Require a valid bound plan and check every
 * nested reference before ownership passes to SelectedBody. Locate a mismatch
 * at its demand and related failing site. Return no partially populated rows.
 */
export function publishBody(
    view: Observations,
    ready: ReadyTasks,
    suppliers: Suppliers,
    fields: TaskFields,
    storage: StorageUses,
): SelectedBody | SelectionIssue {
    design();
}
