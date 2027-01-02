/** [lld]
 * Publish a joined evaluation as a computed symbolic literal at its original site.
 * The checked call phase that delivers the value supplies its installation point.
 * A written function's result has its declared origin paths. Never attach the expanded
 * paths of the application used to number that function to an open result.
 * Read the selected identity of an arrow or named function at the
 * corresponding member occurrence before publishing the written body.
 * Publish a narrowing only on a reachable payload projection, stamped for this body.
 * Publish a counted loop only after ruling out captures and escapes. A private counter can survive suspension. Preserve the selected frame and resumption points.
 * Preserve each staged pattern delivery and its checked destination together.
 * When a proof was reverified from the whole template, resolve every literal and
 * every constant switch label through the final proof's literal table. An open
 * operand is a SymbolicLiteral and a switch with one must evaluate its keys.
 * Reused applications have program ids already.
 * Close a selected body's executable rows over the verified facts.
 * Only Selection.body and the four reads on SelectedBody expose those rows.
 * Return a failed local callback proof at the selected call with its specific reason. Never publish the unproved invocation.
 *
 * For strict operands of a scalar, comparison, call, interpolation or shared array build,
 * determine saved observations from right to left, including callee
 * and receiver. A later operand includes its entire evaluation. An
 * observation saved inside its receiver, selector, argument or branch
 * can precede its own unsaved result. Complete earlier effects first.
 * Index these observations by occurrence using the ordinary use decision.
 * An extra save required by ordering itself already has a later save
 * inside the same expression. Do not move a save out of its branch.
 * Use orderedUse for each. Publish operands in
 * their original order. Reject a missing required observation with a
 * SelectionIssue at the strict expression. A conditional arm is not a strict sibling and
 * a construction installs each item at its checked point. Group only
 * adjacent initializers with one common install. Never delay a range,
 * unpack, cleanup or an earlier independent installation.
 * Publish the joined failure convention for a written body. Keep each selected caller on its own proven convention.
 */

import { design } from "../../../design.js";
import type { StorageUses } from "../selection/storage.js";
import type { ReadyTasks } from "../selection/ready.js";
import type { Suppliers } from "../selection/suppliers.js";
import type { TaskFields } from "../selection/task-fields.js";
import type { SelectionIssue } from "../selection/facts.js";
import type { SelectedBody } from "../control/bodies.js";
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
 * Summarize offers once per selected body in child-before-parent order.
 * Count an Offer exactly when its waiting.point event is reachable in
 * some context. Entry alone can precede an operand that never completes.
 * Include the ordinary Offer inside a delegated traversal. A wait, a
 * traversal request and an offer in another routine contribute nothing.
 * At each Protected publish the separate answers for body and handler.body.
 * A finalizer cannot offer an item. An absent child gives false. Propagate their disjunction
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
 * For a suspending task publish the boundary proved by taskPrefix.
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
 * On a device read the fixed supplier selected for each slot, including
 * locals, inputs and captures. Publish DeviceSupplier on its Binding before
 * any use. At a reached FunctionValue construction publish the environment
 * number for that device instance and expression. Leave deviceLayout null
 * on hosts and at other occurrences. Preserve the environment for a function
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
