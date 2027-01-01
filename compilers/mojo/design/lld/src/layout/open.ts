/** [lld]
 * Answers about the types of a written body, which keep the parameters of their declaration. A parameter itself has
 * no form: each place that handles one uses ReadOf, lendany, copyany and end of the runtime. Every other open type
 * has the form of any closed application of the same declaration: its field names, field order and arms. The types
 * of fields and arms always come from the open type, never from that application.
 */
import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId } from "@types/rows/type-rows";

export class OpenTypes {
    /** [lld] Pair the declared types of fields, results, slots and expressions with their closed types once. */
    constructor(program: Program, selection: Selection) {
        design();
    }
    /** [lld] The closed application that tells the form. The type itself if it is closed or a parameter. */
    form(type: TypeId): TypeId {
        design();
    }
    variable(type: TypeId): boolean {
        design();
    }
    /** [lld] Whether a value owns a value of a parameter type, so that its end is written. A class counts only the parameters that own storage in its fields. */
    owns(type: TypeId): boolean {
        design();
    }
}
