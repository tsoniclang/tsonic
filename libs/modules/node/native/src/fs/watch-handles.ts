import { Rc } from "common:rc";
import { drop } from "lang:classes";
import { Listeners } from "../events/transport";
import type { Watch } from "common:fs/watch";
import { WatchEvent } from "./stats";

export class Source {
    readonly watch: Watch;
    readonly changes: Listeners<(event: WatchEvent) => void>;
    readonly errors: Listeners<(error: Error) => void>;

    constructor(watch: owned<Watch>) {
        this.watch = move(watch);
        this.changes = new Listeners<(event: WatchEvent) => void>();
        this.errors = new Listeners<(error: Error) => void>();
    }

    close(): void {
        try {
            this.watch.close();
        } finally {
            this.changes.clear();
            this.errors.clear();
        }
    }

    @drop
    release(this: mut<Source>): void {
        try {
            this.close();
        } catch {}
    }
}

export class FSWatcherHandle {
    readonly source: Rc<Source>;

    constructor(watch: owned<Watch>) {
        this.source = new Rc<Source>(new Source(move(watch)));
    }
}
