import type { ImplicitlyCopyable } from "../platform/core.js";
import type { EnvelopeField, InputCode, InvalidField, RowField } from "../platform/vocabulary.js";
import type { ModuleKey } from "../source/project.js";
import type { Budget } from "./dimensions.js";

// The first thing that is wrong with a project. `key` is null if it is not about one module.
export class InputIssue implements ImplicitlyCopyable {
    readonly code: InputCode;
    readonly field: InvalidField;
    readonly key: ModuleKey | null;
    // Only for a text that cannot be decoded: the path to show.
    readonly path: string | null;
    // Only for a description: the id that is wrong.
    readonly item: string | null;

    private constructor(code: InputCode, field: InvalidField, key: ModuleKey | null, path: string | null,
        item: string | null) {
        this.code = code;
        this.field = field;
        this.key = key;
        this.path = path;
        this.item = item;
    }

    static envelope(field: EnvelopeField): InputIssue { return new InputIssue("IN01", field, null, null, null); }
    static limit(field: Budget): InputIssue { return new InputIssue("IN02", field.name, null, null, null); }
    static row(field: RowField): InputIssue { return new InputIssue("IN03", field, null, null, null); }
    static duplicate(key: ModuleKey): InputIssue { return new InputIssue("IN04", "key", key, null, null); }
    static encoding(key: ModuleKey, path: string): InputIssue { return new InputIssue("IN05", "utf8", key, path, null); }
    static missing(key: ModuleKey): InputIssue { return new InputIssue("IN06", "root", key, null, null); }
    static repeatedRoot(key: ModuleKey): InputIssue { return new InputIssue("IN07", "root", key, null, null); }
    static mapping(key: ModuleKey | null): InputIssue { return new InputIssue("IN08", "mappings", key, null, null); }
    // Something was added after its time, or a second answer was given.
    static late(field: string, key: ModuleKey | null): InputIssue { return new InputIssue("IN10", field, key, null, null); }
    // What a target has described. The field is the rule, or the code of a finding in a described module.
    static description(key: ModuleKey | null, item: string | null, rule: string): InputIssue {
        return new InputIssue("IN10", rule, key, null, item);
    }
}
