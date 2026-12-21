import { Error, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";

export class ExpressionPosition implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 4) throw new Error("Unknown expression position");
        this.code = code;
    }

    receiver(): boolean { return this.code === 1; }
    callee(): boolean { return this.code === 2; }
    write(): boolean { return this.code === 3; }
    update(): boolean { return this.code === 4; }
    destination(): boolean { return this.write() || this.update(); }
}

export const valuePosition = new ExpressionPosition(0);
export const receiverPosition = new ExpressionPosition(1);
export const calleePosition = new ExpressionPosition(2);
export const writePosition = new ExpressionPosition(3);
export const updatePosition = new ExpressionPosition(4);
