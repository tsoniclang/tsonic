import { TextIndex } from "@base/text/text-index";
import type { mut, uint32 } from "@platform/core";
import { needsOf, type RuntimeFile } from "./catalog.js";

// The runtime files that the output needs, each once, in the order of their first use.
export class RuntimeFiles {
    private names: TextIndex;

    constructor() { this.names = new TextIndex(0xffff_ffff); }

    use(this: mut<RuntimeFiles>, file: RuntimeFile): void {
        this.names.intern(file.name);
        this.follow(file.needs);
        this.follow(file.also);
    }

    private follow(this: mut<RuntimeFiles>, first: string | null): void {
        let needs = first;
        while (needs !== null) {
            this.names.intern(needs);
            needs = needsOf(needs);
        }
    }

    count(): uint32 { return this.names.count(); }
    at(position: uint32): string { return this.names.key(position); }
}
