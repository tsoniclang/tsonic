// Carry complete member names across the command boundary. Keep the physical
// source identity separate from the identifier spelled in a generated call.
export class Supplier implements ImplicitlyCopyable {
    readonly id: string;
    readonly name: string;
    readonly source: string;
    readonly signature: string | null;
    readonly supported: boolean;
    access: string;
    constructor(id: string, name: string, source: string, signature: string | null, supported: boolean) {
        this.id = id;
        this.name = name;
        this.source = source;
        this.signature = signature;
        this.supported = supported;
        this.access = "method";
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

// Never print an unvalidated metadata spelling as C# syntax.
export function identifier(name: string): boolean {
    let first = true;
    for (const code of name) {
        if (code !== 95 && !(code >= 65 && code <= 90) && !(code >= 97 && code <= 122) &&
            (first || code < 48 || code > 57)) return false;
        first = false;
    }
    return !first;
}

export function qualified(name: string): string | null {
    let pieces: string[] = [];
    for (const part of name.split(".")) {
        if (!identifier(part)) return null;
        pieces.add("@" + part);
    }
    return pieces.join(".");
}

