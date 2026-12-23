import { move, type ImplicitlyCopyable, type int32, type owned, type uint32 } from "../platform/core.js";
import { compareText, validLabel } from "../platform/strings.js";
import type { SourceText } from "../platform/text.js";
import type { Id } from "../base/id.js";
import type { IdList } from "../base/id-list.js";

export type ModuleId = Id<ModuleKey>;

// The host boundary also admits untyped callers.
export function validFlag(value: boolean): boolean {
    return value === true || value === false;
}

export class ModuleKey implements ImplicitlyCopyable {
    // The package, or one of several copies of it.
    readonly instance: string;
    readonly module: string;

    constructor(instance: string, module: string) {
        this.instance = instance;
        this.module = module;
    }

    valid(): boolean { return validLabel(this.instance) && validLabel(this.module); }

    // The source of the language itself. No module of a project has an empty name.
    language(): boolean { return this.instance === ""; }

    // That of the language comes last.
    compare(other: ModuleKey): int32 {
        if (this.language() !== other.language()) return this.language() ? 1 : -1;
        const order = compareText(this.instance, other.instance);
        return order === 0 ? compareText(this.module, other.module) : order;
    }
}

export class SourcePaths implements ImplicitlyCopyable {
    readonly logical: string;
    readonly diagnostic: string;

    constructor(logical: string, diagnostic: string) {
        this.logical = logical;
        this.diagnostic = diagnostic;
    }
}

export class UnitSource {
    private readonly identity: ModuleId;
    private readonly name: ModuleKey;
    private readonly paths: SourcePaths;
    private readonly content: SourceText;
    // For a described module, where each import of its text leads. Null for a file.
    private readonly references: IdList<ModuleKey> | null;

    constructor(id: ModuleId, key: ModuleKey, paths: SourcePaths, text: SourceText,
        references: owned<IdList<ModuleKey> | null>) {
        this.identity = id;
        this.name = key;
        this.paths = paths;
        this.content = text;
        this.references = move(references);
    }

    id(): ModuleId {
        return this.identity;
    }

    key(): ModuleKey {
        return this.name;
    }

    logicalPath(): string {
        return this.paths.logical;
    }

    diagnosticPath(): string {
        return this.paths.diagnostic;
    }

    described(): boolean { return this.references !== null; }

    reference(slot: uint32): ModuleId | null { return this.references === null ? null : this.references.at(slot); }

    text(): SourceText {
        return this.content;
    }
}
