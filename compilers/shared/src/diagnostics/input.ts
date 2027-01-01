import { type owned, is, type ImplicitlyCopyable } from "../platform/core.js";
import type { EnvelopeField, InputCode, InvalidField, RowField } from "../platform/vocabulary.js";
import type { ModuleKey } from "../source/project.js";
import type { Budget } from "./dimensions.js";
import type { Location } from "./location.js";

// The id that is wrong in a description. The name in the library is only there for a finding in the text of an item.
export class ItemLabel implements ImplicitlyCopyable {
    readonly id: string;
    readonly native: string | null;

    constructor(id: owned<string>, native: owned<string | null>) {
        this.id = id;
        this.native = native;
    }
}

// The value uses the span in the original text. The location uses the caller's units.
export class InputSite implements ImplicitlyCopyable {
    readonly location: Location;
    readonly value: string | null;

    constructor(location: Location, value: owned<string | null>) {
        this.location = location;
        this.value = value;
    }
}

export class InputCause implements ImplicitlyCopyable {
    readonly code: string;
    readonly site: InputSite;
    readonly related: InputSite | null;

    constructor(code: owned<string>, site: InputSite, related: InputSite | null) {
        this.code = code;
        this.site = site;
        this.related = related;
    }
}

// The first thing that is wrong with a project. `key` is null if it is not about one module.
export class InputIssue implements ImplicitlyCopyable {
    readonly code: InputCode;
    readonly field: InvalidField;
    readonly key: ModuleKey | null;
    // Only for a text that cannot be decoded: the path to show.
    readonly path: string | null;
    // Only for a description.
    readonly item: ItemLabel | null;
    readonly cause: InputCause | null;

    private constructor(
        code: InputCode,
        field: InvalidField,
        key: ModuleKey | null,
        detail: string | InputCause | null,
        item: ItemLabel | null,
    ) {
        this.code = code;
        this.field = field;
        this.key = key;
        this.path = is<string>(detail) ? detail : null;
        this.cause = is<InputCause>(detail) ? detail : null;
        this.item = item;
    }

    static envelope(field: EnvelopeField): InputIssue {
        return new InputIssue("IN01", field, null, null, null);
    }
    static limit(field: Budget): InputIssue {
        return new InputIssue("IN02", field.name, null, null, null);
    }
    static row(field: RowField): InputIssue {
        return new InputIssue("IN03", field, null, null, null);
    }
    static duplicate(key: ModuleKey): InputIssue {
        return new InputIssue("IN04", "key", key, null, null);
    }
    static encoding(key: ModuleKey, path: string): InputIssue {
        return new InputIssue("IN05", "utf8", key, path, null);
    }
    static missing(key: ModuleKey): InputIssue {
        return new InputIssue("IN06", "root", key, null, null);
    }
    static repeatedRoot(key: ModuleKey): InputIssue {
        return new InputIssue("IN07", "root", key, null, null);
    }
    static mapping(key: ModuleKey | null): InputIssue {
        return new InputIssue("IN08", "mappings", key, null, null);
    }
    // Something was added after its time, or a second answer was given.
    static late(field: string, key: ModuleKey | null): InputIssue {
        return new InputIssue("IN10", field, key, null, null);
    }
    // A finding in the text of a described module.
    static inside(key: ModuleKey, item: ItemLabel | null, cause: InputCause): InputIssue {
        return new InputIssue("IN10", cause.code, key, cause, item);
    }
    // What a target has described. The field is the rule.
    static description(key: ModuleKey | null, item: string | null, rule: string): InputIssue {
        return new InputIssue("IN10", rule, key, null, item === null ? null : new ItemLabel(item, null));
    }
}
