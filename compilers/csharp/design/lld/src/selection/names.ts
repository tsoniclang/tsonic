import { design } from "../../design.js";
import type { Declarations } from "../layout/platform.js";
import type { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import type { SourceSite } from "@program/targets/refusal";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";

export class Supplier {
    alternatives: Supplier[];
    fixed: TypeId[];
    tuple: string[];
    outputs: string[];
    positions: uint32[];
    forms: string[];
    resultForm: string;
    expansion: string;
    readonly id: string;
    readonly name: string;
    readonly source: string;
    readonly signature: string | null;
    readonly supported: boolean;
    access: string;
    instance: boolean;
    exclusive: boolean;
    raw: boolean;
    requiresUnsafe: boolean;
    serialCallbacks: boolean;
    owner: string;
    omitted: uint32;
    constructor(id: string, name: string, source: string, signature: string | null, supported: boolean) {
        design();
    }
}

export class OutputNames {
    images: Map<uint32, string>;
    declarations: Declarations;
    sourceStorage: Map<string, string>;
    sourceFields: Map<string, string>;
    owners: Map<uint32, string>;
    suppliers: Supplier[];
    constructor() {
        design();
    }
}

export function sourceMember(program: Program, row: External, member: string): string {
    design();
}

export function supply(names: mut<OutputNames>, row: External, owner: string, path: string, member: string): void {
    design();
}

export class Link {
    readonly key: Id<ExternalKey>;
    readonly supplier: uint32 | null;
    readonly site: SourceSite;
    constructor(key: Id<ExternalKey>, supplier: uint32 | null, site: SourceSite) {
        design();
    }
}
