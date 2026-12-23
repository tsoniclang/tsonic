import type { ExternalRules } from "./external.js";
import { rowAt, rowCount, type List } from "../platform/list.js";
import { move, invalidRange, type borrow, type ImplicitlyCopyable, type int32, type owned, type uint32 } from "../platform/core.js";
import { compareText, validLabel } from "../platform/strings.js";
import type { SourceText } from "../platform/text.js";
import type { Id } from "../base/id.js";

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

    compare(other: ModuleKey): int32 {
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
    private readonly contracts: List<ExternalRules> | null;

    constructor(id: ModuleId, key: ModuleKey, paths: SourcePaths, text: SourceText,
        contracts: owned<List<ExternalRules> | null>) {
        this.identity = id;
        this.name = key;
        this.paths = paths;
        this.content = text;
        this.contracts = move(contracts);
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

    externalCount(): uint32 { return this.contracts === null ? 0 : rowCount(this.contracts); }

    external(slot: owned<uint32>): borrow<ExternalRules> {
        if (this.contracts === null) invalidRange("Missing binding package");
        return rowAt(this.contracts, slot);
    }

    text(): SourceText {
        return this.content;
    }
}
