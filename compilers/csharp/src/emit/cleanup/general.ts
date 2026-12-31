import type { ImplicitlyCopyable } from "@platform/core";

export class ContentCall implements ImplicitlyCopyable {
    readonly expression: uint32;
    constructor(expression: uint32) {
        this.expression = expression;
    }
}
