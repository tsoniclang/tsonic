/** [lld]
 * For a direct conversion, fit the digits to the source domain selected by each destination.
 * A floating token uses its default for an integer destination. Ordinary contextual fitting
 * does not acquire this permission.
 * Owns: Signed literals, peer and destination evidence
 * Excludes: Bit encoding
 * Check representability across the projected alternatives in canonical order. Never use a literal to
 * invent a type satisfying a declaration constraint.
 */

import { design } from "../../design.js";
import type { Code, Difference } from "../../diagnostics/detail.js";
import type { Reports } from "../../diagnostics/reports.js";
import { NumericDomain } from "../../names/declarations/standard.js";
import { type owned, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { Literal as Magnitude } from "../../types/domains/literals.js";
import { OpenNumber } from "../../types/builtins/open-numbers.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import type { ExpressionId } from "../rows/expressions.js";
import type { Destination } from "../places/findings.js";

export class WrittenNumber implements ImplicitlyCopyable {
    readonly token: NodeId;
    readonly floating: boolean;
    readonly negative: boolean;

    constructor(token: NodeId, floating: boolean, negative: boolean) {
        design();
    }

    preferred(): NumericDomain {
        design();
    }
}

export function writtenNumber(syntax: Syntax, node: NodeId): WrittenNumber | null {
    design();
}

function fit(value: Magnitude, written: WrittenNumber, domain: NumericDomain): Scalar | null {
    design();
}

export class Unfit implements ImplicitlyCopyable {
    readonly code: Code<Difference>;
    readonly spelling: string;
    readonly member: NumericDomain | null;

    constructor(code: Code<Difference>, spelling: owned<string>, member: NumericDomain | null) {
        design();
    }
}

export function fitNumber(
    context: Context,
    node: NodeId,
    destination: TypeId | null,
    reports: mut<Reports>,
    conversion: boolean,
): Scalar | OpenNumber | Unfit | null {
    design();
}

export class LiteralInput implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly destination: Destination;
    readonly number: WrittenNumber;

    constructor(node: NodeId, destination: Destination, number: WrittenNumber) {
        design();
    }

    fit(context: Context, rows: mut<TypedRows>, reports: mut<Reports>): ExpressionId | null {
        design();
    }
}
