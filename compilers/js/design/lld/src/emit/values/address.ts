import { design } from "../../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { ExpressionId } from "../frame/expression.js";

/** [lld] Store a native expression with the key or member that selects a location. */
/** [lld] Native representations of selected addresses and values. This unit never traverses a projection expression. */
/** [lld] The evaluated backing and its selected key, or a direct assignable local. */
export class Address implements ImplicitlyCopyable {
    /** [lld] Stable base expression in the emitted tree. */
    readonly base: ExpressionId;
    /** [lld] Evaluated key, absent on a direct local. */
    readonly key: ExpressionId | null;
    /** [lld] Native member spelling when a fixed field permits property syntax. */
    readonly known: string | null;
    /** [lld] Companion lvalue for an address-valued field, consumed when crossing the explicit dereference. */
    readonly companion: ExpressionId | null;
    /** [lld] Keep the base and key together until the final use or installation. */
    constructor(base: ExpressionId, key: ExpressionId | null, known: string | null, companion: ExpressionId | null) {
        design();
    }
}

/** [lld] A direct native value or an evaluated location passed as two words. */
export class Stored implements ImplicitlyCopyable {
    /** [lld] Read value, transferred owner or location base. */
    readonly value: ExpressionId;
    /** [lld] Location key when required by the ABI, otherwise absent. */
    readonly key: ExpressionId | null;
    /** [lld] The fixed field that supplies this value, available until the operand chooses its access. */
    readonly field: Address | null;
    /** [lld] A dynamic key denotes a pair. A fixed address denotes the corresponding member expression. Null denotes an ordinary value. */
    constructor(value: ExpressionId, location: ExpressionId | Address | null) {
        design();
    }
}
