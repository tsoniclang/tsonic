/** [lld]
 * Data and work: Field, module or encoding failure and its public issue
 * Excludes: looking up syntax
 */

import { design } from "../design.js";
import type { ImplicitlyCopyable } from "../platform/core.js";
import type { EnvelopeField, InputCode, InvalidField, RowField } from "../platform/vocabulary.js";
import type { ModuleKey } from "../source/project.js";
import type { Budget } from "./dimensions.js";

export class ItemLabel implements ImplicitlyCopyable {
    readonly id: string;
    readonly native: string | null;

    constructor(id: string, native: string | null) {
        design();
    }
}

export class InputIssue implements ImplicitlyCopyable {
    readonly code: InputCode;
    readonly field: InvalidField;
    readonly key: ModuleKey | null;
    readonly path: string | null;
    readonly item: ItemLabel | null;

    private constructor(
        code: InputCode,
        field: InvalidField,
        key: ModuleKey | null,
        path: string | null,
        item: ItemLabel | null,
    ) {
        design();
    }

    static envelope(field: EnvelopeField): InputIssue {
        design();
    }
    static limit(field: Budget): InputIssue {
        design();
    }
    static row(field: RowField): InputIssue {
        design();
    }
    static duplicate(key: ModuleKey): InputIssue {
        design();
    }
    static encoding(key: ModuleKey, path: string): InputIssue {
        design();
    }
    static missing(key: ModuleKey): InputIssue {
        design();
    }
    static repeatedRoot(key: ModuleKey): InputIssue {
        design();
    }
    static mapping(key: ModuleKey | null): InputIssue {
        design();
    }
    static late(field: string, key: ModuleKey | null): InputIssue {
        design();
    }
    static inside(key: ModuleKey, item: ItemLabel | null, code: string): InputIssue {
        design();
    }
    static description(key: ModuleKey | null, item: string | null, rule: string): InputIssue {
        design();
    }
}
