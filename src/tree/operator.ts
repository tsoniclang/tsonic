import type { ImplicitlyCopyable } from "@platform/core";

export class BinaryOperator implements ImplicitlyCopyable {
    readonly text: string;
    readonly method: boolean;

    constructor(text: string, method: boolean) {
        this.text = text;
        this.method = method;
    }
}
