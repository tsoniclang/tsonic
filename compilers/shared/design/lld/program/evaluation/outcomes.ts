/** [lld]
 * Responsibility: Translate the value, budget refusal or failure and its origins into the caller's vocabulary
 * Attribute a false check to the concrete requester. Format the selected
 * declaration name and ordered typed inputs, using type names for queries
 * and escaped scalar values for text and characters. Relate the declared
 * check and the application chain. Preserve a thrown message and the
 * existing distinction between a prohibited effect, fault and budget.
 * Do not store a caller-specific finding in the shared term answer.
 */

import { design } from "../../design.js";
import type { Request } from "../../types/rows/environments.js";
import type { PrivateGroup } from "./private.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Account } from "../../evaluate/state/account.js";
import { Machine } from "../../evaluate/state/machine.js";
import { Escaped, Prohibited, Refused, type Trail } from "../../evaluate/state/outcome.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { EvaluationLimits } from "../../source/limits.js";
import type { Span } from "../../source/span.js";
import type { Syntax } from "../../syntax/tree/tree.js";

export function failure(
    syntax: Syntax,
    site: Span,
    trail: Trail,
    result: Prohibited | Escaped | null,
    requests: List<Span> | null,
): Finding {
    design();
}

export function memberFailure(
    bindings: Bindings,
    headers: Headers,
    site: Span,
    machine: Machine,
    result: Prohibited,
): Finding | null {
    design();
}

export function argumentFailure(
    inputs: PrivateGroup,
    syntax: Syntax,
    site: Span,
    machine: Machine,
    result: Prohibited,
): Finding | null {
    design();
}

/** [lld] Consume a required answer at its use. A cached false is still a failure. */
export function acceptsAnswer(bindings: Bindings, headers: Headers, request: Request, reports: mut<Reports>): boolean {
    design();
}

export class Evaluations {
    account: Account;

    constructor(limits: EvaluationLimits) {
        design();
    }

    failed(syntax: Syntax, site: Span, machine: Machine, result: Prohibited | Refused, reports: mut<Reports>): void {
        design();
    }
}
