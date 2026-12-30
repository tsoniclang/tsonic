import type { Binding, ConstructorBody } from "@program/targets/control/bodies";
import type { BindingRef } from "@core/bodies/structure";
import type { ImplicitlyCopyable } from "@platform/core";

export class ConstructionPlan implements ImplicitlyCopyable {
    readonly receiver: BindingRef;
    readonly addressRequired: boolean;
    readonly partial: boolean;
    constructor(form: ConstructorBody, receiver: Binding) {
        this.receiver = form.receiver;
        this.addressRequired = receiver.storage.addressRequired;
        this.partial = receiver.storage.partial;
    }
}
