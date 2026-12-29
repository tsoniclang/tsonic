import { TextIndex } from "@base/text/text-index";
import { type mut, type uint32 } from "@platform/core";

// Uses of generated items, recorded where their calls and constructors are made.
export class Usage {
    privateTypes: boolean;
    wait: boolean;
    launch: boolean;
    background: boolean;
    file: boolean;
    standard: boolean;
    readsFile: boolean;
    private named: TextIndex;
    private stored: TextIndex;
    private calls: TextIndex;

    constructor() {
        this.privateTypes = false;
        this.wait = false;
        this.launch = false;
        this.background = false;
        this.file = false;
        this.standard = false;
        this.readsFile = false;
        this.named = new TextIndex(0xffff_fff0);
        this.stored = new TextIndex(0xffff_fff0);
        this.calls = new TextIndex(0xffff_fff0);
    }

    role(this: mut<Usage>, role: string): void {
        if (role === "task.background") {
            this.background = true;
        }
        if (role === "io.adopt") {
            this.file = true;
        }
        if (role === "io.standard") {
            this.standard = true;
        }
        if (role === "io.descriptor" || role === "io.file") {
            this.readsFile = true;
        }
    }

    name(this: mut<Usage>, path: string): void {
        this.named.intern(path);
    }
    names(path: string): boolean {
        return this.named.lookup(path) !== null;
    }
    store(this: mut<Usage>, path: string): void {
        this.stored.intern(path);
    }
    invoke(this: mut<Usage>, path: string): void {
        this.calls.intern(path);
    }
    constructs(path: string): boolean {
        return this.stored.lookup(path) !== null;
    }
    invokes(path: string): boolean {
        return this.calls.lookup(path) !== null;
    }

    include(this: mut<Usage>, part: Usage): void {
        this.wait = this.wait || part.wait;
        this.launch = this.launch || part.launch;
        this.background = this.background || part.background;
        this.file = this.file || part.file;
        this.standard = this.standard || part.standard;
        this.readsFile = this.readsFile || part.readsFile;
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
