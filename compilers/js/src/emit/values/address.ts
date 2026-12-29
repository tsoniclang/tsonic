import { type ImplicitlyCopyable, is } from "@platform/core";
import { type ExpressionId } from "../frame/expression.js";

export class Address implements ImplicitlyCopyable {
    readonly base: ExpressionId;
    readonly key: ExpressionId | null;
    readonly known: string | null;
    readonly companion: ExpressionId | null;

    constructor(base: ExpressionId, key: ExpressionId | null, known: string | null, companion: ExpressionId | null) {
        this.base = base;
        this.key = key;
        this.known = known;
        this.companion = companion;
    }
}

export class Stored implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly key: ExpressionId | null;

    readonly field: Address | null;

    constructor(value: ExpressionId, location: ExpressionId | Address | null) {
        this.value = value;
        if (is<Address>(location)) {
            this.field = location;
            this.key = null;
        } else {
            this.field = null;
            this.key = location;
        }
    }
}
