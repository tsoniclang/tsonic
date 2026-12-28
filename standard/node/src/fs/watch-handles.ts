import { Listeners } from "../events/transport";
import { NativeWatch, watchClose, watchClosed } from "./inotify";
import { WatchEvent } from "./stats";

export class Source {
    readonly watch: NativeWatch;
    readonly changes: Listeners<(event: WatchEvent) => void>;
    readonly errors: Listeners<(error: Error) => void>;

    constructor(watch: NativeWatch) {
        this.watch = watch;
        this.changes = new Listeners<(event: WatchEvent) => void>();
        this.errors = new Listeners<(error: Error) => void>();
    }

    close(): void {
        if (watchClosed(this.watch)) return;
        watchClose(this.watch);
        this.changes.clear();
        this.errors.clear();
    }

    @drop
    release(this: mut<Source>): void {
        try { this.close(); } catch { }
    }
}

export class FSWatcherHandle {
    readonly source: Shared<Source>;

    constructor(watch: NativeWatch) {
        this.source = new Shared<Source>(new Source(watch));
    }
}
