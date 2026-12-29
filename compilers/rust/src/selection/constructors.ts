/** [lld]
 * Owns: Placement for the selected receiver.
 * Excludes: A scan for uses of the whole receiver.
 */

import type { Binding, ConstructorBody } from "@program/targets/control/bodies";
import type { BindingRef } from "@core/bodies/structure";
import type { ImplicitlyCopyable } from "@platform/core";

/** [lld] Bind the constructor receiver to stable native storage. Use explicit partial fields only when the selected occupancy permits them. */
export class ConstructionPlan implements ImplicitlyCopyable {
    /** [lld] Receiver that becomes the result at completion. */
    readonly receiver: BindingRef;
    /** [lld] Keep a stable location whenever required. */
    readonly addressRequired: boolean;
    /** [lld] Some fields may need an individual end before completion. */
    readonly partial: boolean;
    constructor(form: ConstructorBody, receiver: Binding) {
        this.receiver = form.receiver;
        this.addressRequired = receiver.storage.addressRequired;
        this.partial = receiver.storage.partial;
    }
}
