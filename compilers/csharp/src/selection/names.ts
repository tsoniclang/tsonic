import type { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import type { SourceSite } from "@program/targets/refusal";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import { className, Declarations, identifier } from "../layout/platform.js";
// Carry complete member names across the command boundary. Keep the physical
// source identity separate from the identifier spelled in a generated call.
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
        this.alternatives = [];
        this.fixed = [];
        this.tuple = [];
        this.outputs = [];
        this.positions = [];
        this.forms = [];
        this.resultForm = "";
        this.expansion = "";
        this.id = id;
        this.name = name;
        this.source = source;
        this.signature = signature;
        this.supported = supported;
        this.access = "method";
        this.instance = false;
        this.exclusive = false;
        this.raw = false;
        this.requiresUnsafe = false;
        this.serialCallbacks = false;
        this.owner = "";
        this.omitted = 0;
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
        this.images = new Map<uint32, string>();
        this.declarations = new Declarations();
        this.sourceStorage = new Map<string, string>();
        this.sourceFields = new Map<string, string>();
        this.owners = new Map<uint32, string>();
        this.suppliers = [];
    }
}

export function sourceMember(program: Program, row: External, member: string): string {
    const declaration = row.declaringClass;
    if (row.signature.receiver || row.constructs() || declaration === null) {
        return member;
    }
    return program.name(declaration) + "." + member;
}

export function supply(names: mut<OutputNames>, row: External, owner: string, path: string, member: string): void {
    names.owners.set(row.module.position, owner);
    let target = owner;
    let valid = true;
    for (const part of member.split(".")) {
        if (!identifier(part)) {
            valid = false;
        }
        target += "." + className(part);
    }
    names.suppliers.push(new Supplier(row.rules.id, target, path, null, valid));
}

export class Link {
    readonly key: Id<ExternalKey>;
    readonly supplier: uint32 | null;
    readonly site: SourceSite;
    constructor(key: Id<ExternalKey>, supplier: uint32 | null, site: SourceSite) {
        this.site = site;
        this.key = key;
        this.supplier = supplier;
    }
}
