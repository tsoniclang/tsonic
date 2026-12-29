/** [lld]
 * Responsibility: Translate the value, budget refusal or failure and its origins into the caller's vocabulary
 */

import { design } from "../../design.js";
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

export class Evaluations {
    account: Account;

    constructor(limits: EvaluationLimits) {
        design();
    }

    failed(syntax: Syntax, site: Span, machine: Machine, result: Prohibited | Refused, reports: mut<Reports>): void {
        design();
    }
}
