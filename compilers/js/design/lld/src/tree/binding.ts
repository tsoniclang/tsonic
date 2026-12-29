import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";

export class Binding implements ImplicitlyCopyable {
    readonly wanted: string | null;

    constructor(wanted: string | null) {
        design();
    }
}

export class Label implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}
