/** [lld]
 * Responsibility: Verify one early request with everything that it can reach, and run it
 * Pass a required static application through the existing early private group, including the selected
 * function dependencies. Verify the group before asking for a value. Reuse the normal effect and
 * failure rules. No parser or type checker may execute the function.
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Span } from "../../source/span.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Bodies } from "../search/bodies.js";
import type { Initializers } from "../templates/initializers.js";
import type { Evaluations } from "./outcomes.js";
import { type Asked, Reached } from "./private.js";

export class Early {
    sound: boolean;
    missing: DeclarationId | null;
    sites: List<Span>;
    failed: IdList<Declaration>;

    constructor(bindings: Bindings, reached: Reached, asked: Asked | null, constant: DeclarationId | null) {
        design();
    }

    value(
        this: mut<Early>,
        headers: mut<Headers>,
        bodies: mut<Bodies>,
        inputs: Initializers,
        evaluations: mut<Evaluations>,
        reports: mut<Reports>,
    ): TypeId | null {
        design();
    }
}
