import { design } from "../../design.js";
import { type mut, type uint32 } from "@platform/core";

export class TakenNames {
    constructor() {
        design();
    }

    take(this: mut<TakenNames>, place: uint32, name: string): boolean {
        design();
    }

    has(place: uint32, name: string): boolean {
        design();
    }

    free(this: mut<TakenNames>, place: uint32, preferred: string): string {
        design();
    }

    /** [lld] Number competing generated names from firstSuffix. Skip names reserved ahead of the allocation. */
    suggested(this: mut<TakenNames>, place: uint32, wanted: string, firstSuffix: uint32, multiple: boolean): string {
        design();
    }
}
