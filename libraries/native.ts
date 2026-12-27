import { Link } from "./links";

export class Native {
    private suppliers: Map<string, string>;
    constructor() { this.suppliers = new Map<string, string>(); }

    bind(this: mut<Native>, assembly: string, stem: string, path: string, member: string): Link {
        if (path.isEmpty) { throw new Error("missing native source " + stem); }
        const owner = stem.split("/").join("_");
        // The class belongs to the member path. All classes of the file
        // share the same outer supplier and conflict check.
        const key = assembly + "::" + owner;
        const previous = this.suppliers.get(key);
        if (previous !== null && previous !== path) {
            throw new Error("conflicting suppliers " + previous + " and " + path);
        }
        this.suppliers.set(key, path);
        return new Link(assembly, owner, member, 0);
    }
}
