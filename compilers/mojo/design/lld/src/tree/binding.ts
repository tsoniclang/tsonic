/** [lld] Keep the requested declaration name separate from a generated suggestion and the first suffix. A null wanted name remains an unnamed temporary for ownership. The stem changes neither reference identity nor transfer. */
import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";

export class Binding implements ImplicitlyCopyable {
    readonly wanted: string | null;

    capture: boolean;

    constructor(wanted: string | null) {
        design();
    }
}
