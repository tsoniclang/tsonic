import { Item, Library } from "./links";

// Contracts of built-in attributes. No library text becomes attribute syntax.
export class Marker {
    readonly id: string;
    readonly crate: string;
    readonly version: string;
    readonly path: string;
    readonly features: string[];
    readonly sites: string[];
    readonly parameters: string[];
    readonly conflicts: string[];
    readonly unsafe: boolean;
    readonly repeatable: boolean;

    constructor(instance: string, name: string) {
        if (!instance.startsWith("core#")) { throw new Error("Expected a core instance"); }
        this.crate = "core";
        this.version = "1.98.1";
        this.features = [];
        this.conflicts = [];
        this.path = name;
        this.id = instance + "::attribute::" + name;
        this.unsafe = false;
        this.repeatable = false;
        let sites: string[] = [];
        let parameters: string[] = [];
        if (name === "cold" || name === "must_use") {
            sites.add("function");
            sites.add("method");
        }
        if (name === "derive" || name === "must_use") {
            sites.add("class");
            sites.add("record");
        }
        if (name === "derive") { parameters.add("string"); }
        this.sites = move(sites);
        this.parameters = move(parameters);
        if (this.sites.count === 0) { throw new Error("No Rust attribute contract for " + name); }
    }

    describe(): Item {
        let item = new Item(this.id.split("::")[0], this.path, "attribute::" + this.path, "");
        item.text = "export declare function " + this.path + "(): void;";
        for (const site of this.sites) { item.whole("markerSite", site); }
        for (const kind of this.parameters) { item.whole("markerInput", kind); }
        item.whole("markerRepeatable", this.repeatable ? "yes" : "no");
        return move(item);
    }
}

export function attribute(name: string): boolean {
    return name === "cold" || name === "must_use" || name === "derive";
}

export function markers(lib: mut<Library>, requested: string[]): void {
    if (lib.module !== "core") { return; }
    for (const name of ["cold", "must_use", "derive"]) {
        let include = requested.count === 0;
        for (const ask of requested) { if (ask === name) { include = true; } }
        if (!include) { continue; }
        const marker = new Marker(lib.instance, name);
        lib.add(marker.describe());
    }
}
