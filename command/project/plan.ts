// What is built, and where its parts are.
import type { EventPlan, FailurePlan, BrokerNames, BrokerPlan, ExecutorNames, ExecutorPlan } from "@public/program";
import { cleaned, holds, replaced, staysInside, within } from "../settings/paths";
import { Entries } from "../settings/exports";
import { Span, TextValue } from "../settings/value";

// A function for callers in the language of the platform.
export class Entry {
    // The logical module.
    readonly module: string;
    readonly at: Span;
    readonly name: string;

    constructor(module: string, at: Span, name: string) {
        this.module = module;
        this.at = at;
        this.name = name;
    }
}

// Only the backend can ask for a private module. Collection fills its resolved identity.
export class Provider {
    readonly wrapper: string;
    readonly runtime: boolean;
    specifier: string;
    factory: string | null;
    needsOffer: boolean;
    eventOwner: string;
    offerName: string;
    offerSpecifier: string;
    offerModule: string;
    needsBroker: boolean;
    needsExecutor: boolean;
    executor: ExecutorNames | null;
    executorSpecifier: string;
    executorModule: string;
    broker: BrokerNames | null;
    brokerSpecifier: string;
    brokerModule: string;
    instance: string;
    module: string;

    constructor(wrapper: string, specifier: string | null) {
        this.wrapper = wrapper;
        this.runtime = specifier === null;
        this.specifier = specifier ?? "";
        this.factory = null;
        this.needsOffer = false;
        this.eventOwner = "";
        this.offerName = "";
        this.offerSpecifier = "";
        this.offerModule = "";
        this.needsBroker = false;
        this.needsExecutor = false;
        this.executor = null;
        this.executorSpecifier = "";
        this.executorModule = "";
        this.broker = null;
        this.brokerSpecifier = "";
        this.brokerModule = "";
        this.instance = "";
        this.module = "";
    }
}

class PackagePaths {
    readonly folder: string;
    readonly pattern: string;
    readonly source: string;

    constructor(folder: string, source: string, pattern: string) {
        this.folder = folder;
        this.pattern = pattern;
        this.source = source;
    }
}

export class Plan implements Entries {
    readonly folder: string;
    // The folder of the sources, from the package.
    private readonly source: string;
    // The folder of the output. It need not exist yet.
    readonly output: string;
    readonly test: boolean;
    entries: Entry[];
    providers: Provider[];
    failure: FailurePlan | null;
    events: EventPlan | null;
    broker: BrokerPlan | null;
    executor: ExecutorPlan | null;
    linux: boolean | null;
    // The places of entries whose path is no module in the folder of the sources. The command refuses them.
    strays: Span[];
    private natives: Map<string, PackagePaths>;

    constructor(folder: string, source: string, output: string, test: boolean) {
        this.test = test;
        this.folder = folder;
        this.source = source;
        this.output = output;
        this.entries = [];
        this.providers = [];
        this.failure = null;
        this.events = null;
        this.executor = null;
        this.broker = null;
        this.linux = null;
        this.strays = [];
        this.natives = new Map<string, PackagePaths>();
    }

    // `path` is that of the file for all targets, from the package.
    entry(this: mut<Plan>, path: TextValue, name: string): void {
        const module = moduleIn(this.source, path.text);
        if (module === null) this.strays.add(path.at);
        else this.entries.add(new Entry(module, path.at, name));
    }

    // The selected output system. Portable targets leave this open.
    system(this: mut<Plan>, name: string): void {
        if (name !== "linux" && name !== "macos") throw new Error("Expected linux or macos");
        const linux = name === "linux";
        if (this.linux !== null && this.linux !== linux) throw new Error("Multiple target systems");
        this.linux = linux;
    }

    runtime(this: mut<Plan>, wrapper: string): void {
        for (const row of this.providers) if (row.runtime && row.wrapper === wrapper) return;
        this.providers.add(new Provider(wrapper, null));
    }

    requestOffer(this: mut<Plan>, wrapper: string): void {
        this.runtime(wrapper);
        for (let i: uint32 = 0; i < this.providers.count; i += 1) {
            if (this.providers[i].runtime && this.providers[i].wrapper === wrapper) this.providers[i].needsOffer = true;
        }
    }

    requestBroker(this: mut<Plan>, wrapper: string): void {
        this.request(wrapper, false);
    }

    requestExecutor(this: mut<Plan>, wrapper: string): void {
        this.request(wrapper, true);
    }

    private request(this: mut<Plan>, wrapper: string, driver: boolean): void {
        this.runtime(wrapper);
        for (let i: uint32 = 0; i < this.providers.count; i += 1) {
            if (!this.providers[i].runtime || this.providers[i].wrapper !== wrapper) continue;
            this.providers[i].needsBroker = true;
            if (driver) this.providers[i].needsExecutor = true;
        }
    }

    provider(this: mut<Plan>, wrapper: string, specifier: string): void {
        for (const row of this.providers) {
            if (row.wrapper === wrapper && row.specifier === specifier) return;
        }
        this.providers.add(new Provider(wrapper, specifier));
    }

    // `pattern` has `{path}` for the path of a module without its ending.
    natively(this: mut<Plan>, instance: string, folder: string, source: string, pattern: string): void {
        this.natives.set(instance, new PackagePaths(folder, source, pattern));
    }

    packageFolder(instance: string): string {
        if (!this.natives.has(instance)) throw new Error(`Unknown package instance ${instance}`);
        return this.natives[instance].folder;
    }

    // The source root of this installation, including files in different subfolders.
    nativeFolder(instance: string): string {
        if (!this.natives.has(instance)) throw new Error(`Unknown package instance ${instance}`);
        return this.natives[instance].source;
    }

    // The native file of a module, or `null` for a package without Tsonic sources.
    native(instance: string, module: string): string | null {
        if (!this.natives.has(instance)) return null;
        const end = module.findLast(".ts") ?? module.end;
        return replaced(this.natives[instance].pattern, "{path}", module.slice(module.start, end));
    }
}

function moduleIn(source: string, path: string): string | null {
    const clean = cleaned(path);
    return staysInside(path) && clean !== source && holds(source, clean) && clean.endsWith(".ts") ? within(source, clean) : null;
}
