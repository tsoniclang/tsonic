import { design } from "../../design.js";
import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { ExternalForms } from "@program/targets/external-forms";

/** [lld] The C# declaration behind each native operation. Shared groups the applications by it over all of them. */
export class Operations {
    constructor(program: Program) {
        design();
    }

    forms(program: Program): ExternalForms {
        design();
    }

    first(id: Id<ExternalKey>): uint32 | null {
        design();
    }
}
