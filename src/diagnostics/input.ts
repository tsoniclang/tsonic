import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { RowField, EnvelopeField, InvalidField, InputCode } from "../platform/vocabulary.js";
export type { DescriptorField, InputCode } from "../platform/vocabulary.js";
import { is, move, type owned } from "../platform/core.js";
import type { ModuleKey } from "../source/project.js";
import type { Budget } from "./dimensions.js";

class FieldProblem {
    readonly code: InputCode;
    readonly field: InvalidField;

    constructor(code: InputCode, field: InvalidField) {
        this.code = code;
        this.field = field;
    }
}

class ModuleProblem {
    readonly problem: FieldProblem;
    readonly key: ModuleKey;

    constructor(code: InputCode, field: InvalidField, key: ModuleKey) {
        this.problem = new FieldProblem(code, field);
        this.key = key;
    }
}

class EncodingProblem {
    readonly key: ModuleKey;
    readonly path: string;

    constructor(key: ModuleKey, path: string) {
        this.key = key;
        this.path = path;
    }
}

type InputFailure = FieldProblem | ModuleProblem | EncodingProblem;

export class InputIssue {
    private readonly slot: PrivateRecord<InputFailure>;

    private constructor(failure: owned<InputFailure>) {
        this.slot = storeRecord("InputIssue", move(failure));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    static envelope(field: EnvelopeField): InputIssue {
        return new InputIssue(new FieldProblem("IN01", field));
    }

    static limit(field: Budget): InputIssue {
        return new InputIssue(new FieldProblem("IN02", field.name));
    }

    static row(field: RowField): InputIssue {
        return new InputIssue(new FieldProblem("IN03", field));
    }

    static duplicate(key: ModuleKey): InputIssue {
        return new InputIssue(new ModuleProblem("IN04", "key", key));
    }

    static encoding(key: ModuleKey, path: string): InputIssue {
        return new InputIssue(new EncodingProblem(key, path));
    }

    static missing(key: ModuleKey): InputIssue {
        return new InputIssue(new ModuleProblem("IN06", "root", key));
    }

    static mapping(key: ModuleKey | null): InputIssue {
        if (key === null) return new InputIssue(new FieldProblem("IN08", "mappings"));
        return new InputIssue(new ModuleProblem("IN08", "mappings", key));
    }

    static external(key: ModuleKey): InputIssue {
        return new InputIssue(new ModuleProblem("IN09", "external", key));
    }

    static repeatedRoot(key: ModuleKey): InputIssue {
        return new InputIssue(new ModuleProblem("IN07", "root", key));
    }

    code(): InputCode {
        const failure = readRecord(this, this.slot, "InputIssue");
        if (is<FieldProblem>(failure)) return failure.code;
        if (is<ModuleProblem>(failure)) return failure.problem.code;
        return "IN05";
    }

    field(): InvalidField {
        const failure = readRecord(this, this.slot, "InputIssue");
        if (is<FieldProblem>(failure)) return failure.field;
        if (is<ModuleProblem>(failure)) return failure.problem.field;
        return "utf8";
    }

    key(): ModuleKey | null {
        const failure = readRecord(this, this.slot, "InputIssue");
        if (is<FieldProblem>(failure)) return null;
        if (is<ModuleProblem>(failure)) return failure.key;
        return failure.key;
    }

    diagnosticPath(): string | null {
        const failure = readRecord(this, this.slot, "InputIssue");
        return is<EncodingProblem>(failure) ? failure.path : null;
    }
}
