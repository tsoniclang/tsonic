// What is built, and where its parts are.
import { dirname, join } from "node:path";
import { replaced } from "../settings/paths";
import { Span, TextValue } from "../settings/value";

// A function for callers in the language of the platform. `module` is the path that the settings name, from the package.
export class Entry {
    readonly module: string;
    readonly at: Span;
    readonly name: string;

    constructor(module: string, at: Span, name: string) {
        this.module = module;
        this.at = at;
        this.name = name;
    }
}

export class Plan {
    readonly folder: string;
    // The folder of the output. It need not exist yet.
    readonly output: string;
    entries: Entry[];
    private natives: Map<string, string>;

    constructor(folder: string, output: string) {
        this.folder = folder;
        this.output = output;
        this.entries = [];
        this.natives = new Map<string, string>();
    }

    entry(this: mut<Plan>, module: TextValue, name: string): void { this.entries.add(new Entry(module.text, module.at, name)); }

    // `pattern` has `{path}` for the path of a module without its ending.
    natively(this: mut<Plan>, instance: string, pattern: string): void { this.natives.set(instance, pattern); }

    // The folder that contains all native files of a package.
    nativeFolder(instance: string): string {
        if (!this.natives.has(instance)) throw new Error(`The package ${instance} has no native files`);
        const before = this.natives[instance].split("{path}")[0];
        return dirname(`${before}x`);
    }

    // The native file of a module, or `null` for a package without Tsonic sources.
    native(instance: string, module: string): string | null {
        if (!this.natives.has(instance)) return null;
        const end = module.findLast(".ts") ?? module.end;
        return replaced(this.natives[instance], "{path}", module.slice(module.start, end));
    }
}

export function nativePattern(folder: string, source: string, native: string, target: string, ending: string): string {
    return join(folder, source, replaced(native, "{target}", target) + ending);
}
