import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";

export class Binding implements ImplicitlyCopyable {
    readonly wanted: string | null;

    capture: boolean;

    constructor(wanted: string | null) {
        design();
    }
}
