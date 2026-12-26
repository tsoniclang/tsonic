// Carry complete member names across the command boundary. Keep the physical
// source identity separate from the identifier spelled in a generated call.
export class Supplier implements ImplicitlyCopyable {
    readonly id: string;
    readonly name: string;
    readonly source: string;
    readonly signature: string | null;
    readonly supported: boolean;
    constructor(id: string, name: string, source: string, signature: string | null, supported: boolean) {
        this.id = id;
        this.name = name;
        this.source = source;
        this.signature = signature;
        this.supported = supported;
    }
}

export class OutputNames {
    private files: Map<string, string>;
    suppliers: Supplier[];
    constructor() {
        this.files = new Map<string, string>();
        this.suppliers = [];
    }

    reserve(this: mut<OutputNames>, owner: string, path: string): string | null {
        const old = this.files.get(owner);
        if (old === null) this.files.set(owner, path);
        return old === null || old === path ? null : old;
    }
}
