import { attach, attached, inspect, present, protect, type PrivateValue } from "../platform/private.js";
import type { ExternalRules } from "./external.js";
import { rowAt, rowCount, type List } from "../platform/list.js";
import { move, invalidRange, type borrow, type ImplicitlyCopyable, type int32, type owned, type uint32 } from "../platform/core.js";
import { compareText, type SourceText, validLabel } from "../platform/text.js";
import type { Id } from "../base/id.js";

export type ModuleId = Id<ModuleKey>;

// The host boundary also admits untyped callers.
export function validFlag(value: boolean): boolean {
    return value === true || value === false;
}

class ModuleKeyFields implements ImplicitlyCopyable {
    readonly instance: string;
    readonly module: string;

    constructor(packageInstance: string, module: string) {
        this.instance = packageInstance;
        this.module = module;
    }
}

export class ModuleKey implements ImplicitlyCopyable {
    private readonly slot: PrivateValue<ModuleKeyFields>;

    constructor(packageInstance: string, module: string) {
        this.slot = protect("ModuleKey", new ModuleKeyFields(packageInstance, module));
        this.attach();
    }

    private attach(): void { attach(this, this.slot); }

    static valid(value: ModuleKey): boolean {
        if (!present(value, "ModuleKey") || !attached(value, value.slot)) return false;
        const key = inspect(value, value.slot, "ModuleKey");
        return validLabel(key.instance) && validLabel(key.module);
    }

    packageInstance(): string { return inspect(this, this.slot, "ModuleKey").instance; }
    module(): string { return inspect(this, this.slot, "ModuleKey").module; }

    compare(other: ModuleKey): int32 {
        const left = inspect(this, this.slot, "ModuleKey");
        const right = inspect(other, other.slot, "ModuleKey");
        const order = compareText(left.instance, right.instance);
        return order === 0 ? compareText(left.module, right.module) : order;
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
