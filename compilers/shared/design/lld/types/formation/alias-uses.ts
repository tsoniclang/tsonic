/** [lld]
 * Retain named generic applications of unions and records as spelling evidence, separate
 * from structural type identity. The application carries its completed
 * arguments and the alias body before substitution. Conflicting evidence
 * for the same interned image cannot establish a preferred application.
 */
import { design } from "../../design.js";
import type { TypeId, AliasUse } from "../rows/type-rows.js";
import type { mut } from "../../platform/core.js";

export class AliasUses {
    constructor() {
        design();
    }
    record(this: mut<AliasUses>, type: TypeId, usage: AliasUse): void {
        design();
    }
    application(type: TypeId): AliasUse | null {
        design();
    }
}
