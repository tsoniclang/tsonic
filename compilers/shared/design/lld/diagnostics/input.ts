/** [lld]
 * Data and work: Field, module or encoding failure and its public issue
 * Excludes: looking up syntax
 */

import { design } from "../design.js";
import type { owned, ImplicitlyCopyable } from "../platform/core.js";
import type { EnvelopeField, InputCode, InvalidField, RowField } from "../platform/vocabulary.js";
import type { ModuleKey } from "../source/project.js";
import type { Budget } from "./dimensions.js";
import type { Location } from "./location.js";

export class ItemLabel implements ImplicitlyCopyable {
    readonly id: string;
    readonly native: string | null;

    constructor(id: owned<string>, native: owned<string | null>) {
        design();
    }
}

// The value uses the span in the original text. The location uses the caller's units.
export class InputSite implements ImplicitlyCopyable {
    readonly location: Location;
    readonly value: string | null;

    constructor(location: Location, value: owned<string | null>) {
        design();
    }
}

export class InputCause implements ImplicitlyCopyable {
    readonly code: string;
    readonly site: InputSite;
    readonly related: InputSite | null;

    constructor(code: owned<string>, site: InputSite, related: InputSite | null) {
        design();
    }
}

export class InputIssue implements ImplicitlyCopyable {
    readonly code: InputCode;
    readonly field: InvalidField;
    readonly key: ModuleKey | null;
    readonly path: string | null;
    readonly item: ItemLabel | null;
    readonly cause: InputCause | null;

    private constructor(
        code: InputCode,
        field: InvalidField,
        key: ModuleKey | null,
        detail: string | InputCause | null,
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
    static inside(key: ModuleKey, item: ItemLabel | null, cause: InputCause): InputIssue {
        design();
    }
    static description(key: ModuleKey | null, item: string | null, rule: string): InputIssue {
        design();
    }
}
