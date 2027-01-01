import { Item, Library, standardInstance } from "./links";

// Only rustdoc provides the kind of an imported procedural macro. The link
// carries the public export path, including the dependency's local alias.
export class Marker {
    readonly id: string;
    readonly crate: string;
    readonly instance: string;
    readonly path: string;
    readonly derive: boolean;
    readonly sites: string[];
    readonly parameters: string[];
    readonly unsafe: boolean;
    readonly repeatable: boolean;

    constructor(instance: owned<string>, path: owned<string>, derive: boolean) {
        this.instance = instance;
        this.crate = derive ? path.split("::")[0] : "core";
        this.path = path;
        this.id = instance + "::attribute::" + path;
        this.derive = derive;
        this.unsafe = false;
        this.repeatable = false;
        let sites: string[] = [];
        this.parameters = [];
        if (!derive) {
            if (!standardInstance(instance, "core") || !attribute(path)) {
                throw new Error("Unknown compiler attribute");
            }
            sites.push("function");
            sites.push("method");
        }
        if (derive || path === "must_use") {
            sites.push("class");
            sites.push("record");
        }
        this.sites = move(sites);
    }

    describe(name: string): Item {
        let item = new Item(this.instance, name, "attribute::" + this.path, "");
        item.link.result = this.derive ? "derive" : "attribute";
        item.link.path = this.path;
        item.text = "export declare function " + name + "(): void;";
        for (const site of this.sites) {
            item.whole("markerSite", site);
        }
        item.whole("markerRepeatable", this.repeatable ? "yes" : "no");
        return move(item);
    }
}

export function attribute(name: string): boolean {
    return name === "cold" || name === "must_use";
}

export function markers(lib: mut<Library>, requested: string[]): void {
    if (lib.module !== "core") {
        return;
    }
    for (const name of ["cold", "must_use"]) {
        let include = requested.len() === 0;
        for (const ask of requested) {
            if (ask === name) {
                include = true;
            }
        }
        if (!include) {
            continue;
        }
        const marker = new Marker(lib.instance, name, false);
        lib.add(marker.describe(name));
    }
}
