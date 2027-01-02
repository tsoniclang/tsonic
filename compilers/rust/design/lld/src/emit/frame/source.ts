import type { InstanceId } from "@core/storage/key";
import type { TypeId } from "@types/rows/type-rows";
import type { BindingRef, ExpressionRef } from "@core/bodies/structure";
/** [lld]
 * Read field modes from the same physical owner used for the projection. An open class lacking physical fields cannot confer a loan on an owned field.
 * Resolve the direct routine of a closed or declared call once for both sides
 * of the handoff. A member or an overload uses its trait contract.
 * A record of read fields with an open field stores the address of the actual argument.
 * For a union this is the whole union address. Distinguish it from a stored view of its arms.
 * A projected end on an open type must use the same operation as the written
 * storage element. Decide whether an exchange is needed before either successor runs.
 * Borrow the body directly from WrittenDefinitions. A short-lived view of a
 * requirement head cannot supply the lifetime of a whole visitor.
 * Owns one immutable definition body and its projected cleanup. Use the same stamp for the entire visit.
 * Select the published host or nested arrow from the definition, keeping closed storage evidence at the corresponding site.
 * Admission checks every actual separately. There is no fallback to a closed member when a joined body is required.
 * Excludes program body tables, substitution and verification pools.
 */
import type { Projection } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Cleanup, EndValue } from "@program/targets/control/cleanup";
import { type owned } from "@platform/core";
import { design } from "../../../design.js";
import type { borrow, uint32 } from "@platform/core";
import type { Domain, SelectedBody, Target } from "@program/targets/control/bodies";

/** [lld] A callable or a declared call uses its source signature for parameter and result loans. A structural copy and a machine operation have their own conventions. */
export function directRoutine(page: Source, target: Target): InstanceId | null {
    design();
}

/** [lld] Does this call expose a source signature? */
export function sourceSignature(target: Target): boolean {
    design();
}

/** [lld] Resolve the published body for this definition, including an arrow, in its admitted domain. Borrow from this layout only. */
export function selectedBody(layout: Layout, number: uint32, domain: Domain): borrow<SelectedBody, layout> {
    design();
}

/** [lld] One native caller-loan convention for a task producer and a direct wait on it. Read receiver, parameters and environment from the selected child signature. Include caller addresses inside a read view as well as direct references. */
export function callerLoan(program: Program, layout: Layout, body: SelectedBody): boolean {
    design();
}

/** [lld] Read shared answers throughout native tree construction. */
export class Source {
    /** [lld] Immutable program declarations. */
    readonly program: borrow<Program, program>;
    /** [lld] Selected layouts and linked facts. */
    readonly layout: borrow<Layout, layout>;
    /** [lld] Stamped body supplying statements, expressions, bindings and events. */
    readonly body: borrow<SelectedBody, body>;
    /** [lld] Single projection for the chosen Rust storage. */
    readonly cleanup: Cleanup;
    /** [lld] Report the physical storage of a projected field, including a field common to all selected arms. Null for other projections. */
    fieldView(kind: Projection<Use>): boolean | null {
        design();
    }

    /** [lld] Use the selected direct body's input slots and the shared binding supplier for declared read locals. Preserve closure and generic conventions. A borrowed field already stores the view even when its supplier is a whole place. */
    wholeBinding(id: BindingRef): boolean {
        design();
    }

    /** [lld] Use the checked expression correspondence to address physical
     * storage at a nested projection. Closed owners supply their own path.
     * A missing occurrence cannot supply a layout. Never search a different
     * application for a name. Preserve the written modes and signature. */
    expressionStorage(id: ExpressionRef): TypeId {
        design();
    }
    /** [lld] A test and its proven projection use the same physical enum. For a read use the binding, otherwise the selected expression. Resolve coincident arms before selecting physical storage. */
    unionStorage(id: ExpressionRef, type: TypeId): TypeId {
        design();
    }
    /** [lld] Name the variant at that storage through the shared image of the written arm. Require an image. */
    armImage(storage: TypeId, type: TypeId, member: TypeId): TypeId {
        design();
    }
    /** [lld] Check whole-place work against the family binding plan before reading a displaced or discarded value. Use the selected release on a component. */
    needsEnd(end: EndValue): boolean {
        design();
    }
    /** [lld] Look up the storage of a written binding at its selected
     * application. Closed types use their own storage. A proof-only slot
     * has no closed counterpart and keeps its written type. */
    bindingStorage(id: BindingRef): TypeId {
        design();
    }
    /** [lld] Use the selected storage of an open result consistently for the rendered type
     * and its internal lifetimes. Strip the task shell in a task body. */
    resultStorage(type: TypeId): TypeId {
        design();
    }
    /** [lld] Consult the selected result for a borrowing routine. */
    wholeResult(): boolean {
        design();
    }
    /** [lld] A borrowed optional payload is returned by address, with a scalar read only at the closed call. */
    optionalResult(): boolean {
        design();
    }

    /** [lld] Whether the binding is the receiver or a parameter of this body. Rust keeps the storage behind two inputs apart. */
    isInput(id: BindingRef): boolean {
        design();
    }
    /** [lld] Retain the inputs independently of the mutable native tree. */
    constructor(program: Program, layout: Layout, body: SelectedBody, cleanup: owned<Cleanup>) {
        design();
    }
}
