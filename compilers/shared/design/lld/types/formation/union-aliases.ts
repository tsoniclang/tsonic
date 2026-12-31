/** [lld]
 * Retain named generic union applications as spelling evidence, separate
 * from structural type identity. The application carries its completed
 * arguments and the alias body before substitution. Conflicting evidence
 * for the same interned image cannot establish a preferred application.
 */
import { design } from "../../design.js";
import type { TypeId, UnionUse } from "../rows/type-rows.js";
import type { mut } from "../../platform/core.js";

export class UnionAliases {
    constructor() {
        design();
    }
    record(this: mut<UnionAliases>, type: TypeId, usage: UnionUse): void {
        design();
    }
    application(type: TypeId): UnionUse | null {
        design();
    }
}
