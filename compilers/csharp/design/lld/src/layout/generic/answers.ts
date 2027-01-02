/** [lld]
 * How C# expresses each need. The table is in design/hld/01d-generic-answers.md. Read only the need and its
 * range: the kinds of types in it, and whether an own class is a struct here (`ownStruct`). Never read an
 * application, a name or a library.
 * `rules` has one rule for each heading of that page that begins a parameter or a separate body.
 */
import { design } from "../../design.js";
import type { borrow, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Answer, Need, Rules, Separate, Subject } from "@program/targets/needs/need";
import type { Range } from "@program/targets/needs/range";
import type { Language, Supply, Terms } from "@program/targets/needs/carry";
import type { TypeId } from "@types/rows/type-rows";

export class CSharpLanguage implements Language {
    constructor(program: Program) {
        design();
    }
    rules(): borrow<Rules, this> {
        design();
    }
    answer(need: Need, range: Range): Answer {
        design();
    }
    /** [lld] See supplies.ts. */
    supply(need: Need, subject: Subject, terms: Terms, grows: boolean): Supply | Separate {
        design();
    }
    /** [lld] No need Shape is separate in C#, so this is never asked. */
    form(need: Need, actual: TypeId): uint32 {
        design();
    }
}

/** [lld]
 * Whether every type in the range is a class of the program that C# stores as a struct and answers the
 * interface without a condition beside the bounds of its own declaration, and only once. No shared object,
 * number, text, function value, union or type of another assembly.
 */
export function ownStructs(program: Program, range: Range): boolean {
    design();
}

/** [lld]
 * Whether one static object for each type can answer: the range is limited, every type in it is a number,
 * a boolean, a char or an own struct without a type argument, and no two of them have the same C# type.
 */
export function staticTypes(program: Program, range: Range): boolean {
    design();
}
