import { Link } from "./links";
import { Inputs } from "./packages/record";

export class Native {
    private suppliers: Map<string, string>;
    constructor() { this.suppliers = new Map<string, string>(); }

    bind(this: mut<Native>, assembly: string, stem: string, path: string, member: string): Link {
        if (path.isEmpty) { throw new Error("CSHARP_LINK missing native source " + stem); }
        const owner = stem.split("/").join("_");
        // The class belongs to the member path. All classes of the file
        // share the same outer supplier and conflict check.
        const key = assembly + "::" + owner;
        const previous = this.suppliers.get(key);
        if (previous !== null && previous !== path) {
            throw new Error("CSHARP_LINK conflicting suppliers " + previous + " and " + path);
        }
        this.suppliers.set(key, path);
        return new Link(assembly, owner, member, 0);
    }

    provider(inputs: Inputs, project: string): void {
        const reason = inputs.missing(project);
        if (!reason.isEmpty) { throw new Error("CSHARP_LINK " + reason); }
    }
}
