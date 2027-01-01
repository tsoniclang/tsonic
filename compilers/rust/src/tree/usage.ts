import { concat } from "../platform/format.js";
import { TextIndex } from "@base/text/text-index";
import { type mut, type uint32 } from "@platform/core";

// Uses of generated items, recorded where their calls and constructors are made.
export class Usage {
    private named: TextIndex;
    private stored: TextIndex;
    private calls: TextIndex;

    constructor() {
        this.named = new TextIndex(0xffff_fff0);
        this.stored = new TextIndex(0xffff_fff0);
        this.calls = new TextIndex(0xffff_fff0);
    }

    name(this: mut<Usage>, path: string): void {
        this.named.intern(path);
    }
    names(path: string): boolean {
        return this.named.lookup(path) !== null;
    }
    plain(this: mut<Usage>, path: string): void {
        this.name(path);
        this.store(concat(path, "::Plain"));
    }
    hasPlain(path: string): boolean {
        return this.constructs(concat(path, "::Plain"));
    }
    store(this: mut<Usage>, path: string): void {
        this.stored.intern(path);
    }
    invoke(this: mut<Usage>, path: string): void {
        this.calls.intern(path);
    }
    invokeShared(this: mut<Usage>, path: string): void {
        this.invoke(concat(path, "::call_ref"));
    }
    invokesShared(path: string): boolean {
        return this.invokes(concat(path, "::call_ref"));
    }
    constructs(path: string): boolean {
        return this.stored.lookup(path) !== null;
    }
    invokes(path: string): boolean {
        return this.calls.lookup(path) !== null;
    }

    include(this: mut<Usage>, part: Usage): void {
        for (let i: uint32 = 0; i < part.named.count(); i += 1) {
            this.name(part.named.key(i));
        }
        for (let i: uint32 = 0; i < part.stored.count(); i += 1) {
            this.store(part.stored.key(i));
        }
        for (let i: uint32 = 0; i < part.calls.count(); i += 1) {
            this.invoke(part.calls.key(i));
        }
    }
}
