import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";

// The printer chooses the name. A temporary wants none.
export class Binding implements ImplicitlyCopyable {
    readonly wanted: string | null;

    readonly manual: boolean;

    readonly capture: Member | null;

    constructor(wanted: string | null, manual: boolean, capture: Member | null) {
        this.capture = capture;
        this.wanted = wanted;
        this.manual = manual;
    }
}

export class Member implements ImplicitlyCopyable {
    readonly receiver: Id<Binding>;
    readonly position: uint32;

    constructor(receiver: Id<Binding>, position: uint32) {
        this.receiver = receiver;
        this.position = position;
    }
}
