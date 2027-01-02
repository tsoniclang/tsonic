/** [lld] How Mojo expresses each need of a generic definition, by the table of design/hld/01a-generic-answers.md. Every answer is native. No application, name or library enters. */
import { design } from "../../../design.js";
import type { borrow, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Language, Supply } from "@program/targets/needs/answers";
import type { MemberForms } from "@program/targets/needs/members";
import type { Answer, Need, NeedId, Rules } from "@program/targets/needs/need";
import type { Range } from "@program/targets/needs/range";
import type { TypeId } from "@types/rows/type-rows";

export class MojoLanguage implements Language {
    constructor(program: Program) {
        design();
    }
    /** [lld] Empty. A rule names a parameter that a target adds, and Mojo adds none. */
    rules(): borrow<Rules, this> {
        design();
    }
    /** [lld] Native for every need. A need outside of the table stops with an internal error, so a new fact of shared cannot pass unread. */
    answer(need: Need, range: Range): Answer {
        design();
    }
    /** [lld] No parts, because nothing is handed on. */
    supply(id: NeedId, need: Need, subject: TypeId, grows: boolean): Supply {
        design();
    }
    onClass(need: Need): boolean {
        design();
    }
}

/** [lld] Which needs ask a member of the shared table, and which of them a trait answers without a function between. */
export class MojoMembers implements MemberForms {
    constructor(program: Program) {
        design();
    }
    /** [lld]
     * True for a call of a bound member, an overload of several bodies, an operation that the trait Number does not have,
     * a conversion, a test, the number of a type, and the choice to let a task go on. False for ===, a copy and an end:
     * the runtime has sameany, copyany and end for every type.
     */
    asks(need: Need, range: Range): boolean {
        design();
    }
    /** [lld] True if the subject is a parameter and every type of the declared range is an own struct with the member. An interface that any other type answers has a function, also if no call passes such a type. */
    bounded(need: Need, range: Range): boolean {
        design();
    }
}
