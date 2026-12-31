/** [lld]
 * Project the declaration's ordered checks from the complete Filled
 * substitution including the enclosing scope. Preserve them on the use
 * before alias expansion loses the declaration. This also covers a use
 * created by completing defaults, inference or constructor holes. Keep
 * a partial application open. Only a committed use publishes requests.
 * An unselected trial leaves no work, answer, diagnostic or demand edge.
 */
import { design } from "../../design.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Headers } from "../contracts/completed.js";
import type { Span } from "../../source/span.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { CheckApplication, Request, Environment } from "../../types/rows/environments.js";

export class Actuals implements ImplicitlyCopyable {
    readonly enclosing: Environment | null;
    readonly callable: Environment | null;

    constructor(enclosing: Environment | null, callable: Environment | null) {
        design();
    }

    project(headers: mut<Headers>, template: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        design();
    }

    /** [lld] Substitute the inputs and retain the call even when it has an answer. */
    projectCheck(headers: mut<Headers>, template: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        design();
    }

    application(owner: DeclarationId, receiver: TypeId | null, site: Span): CheckApplication {
        design();
    }

    /** [lld] Close each caller's arguments at the same time as the checked inputs. */
    checkPath(
        headers: mut<Headers>,
        use: Request,
        application: CheckApplication,
        reports: mut<Reports>,
    ): uint32 | null {
        design();
    }

    checks(
        headers: mut<Headers>,
        application: CheckApplication,
        consumer: DeclarationId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
