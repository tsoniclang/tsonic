import type { Endpoint } from "platform:io";
import { Watch as HostWatch, watchOpen as register, watchNext as next } from "platform:fs/watch";

export type WatchRecord = { kind: string; name: string };

export class Watch {
    readonly port: Endpoint;
    private readonly source: HostWatch;

    constructor(path: string, name: string, recursive: boolean) {
        const source = register(path, name, recursive);
        this.port = source.port;
        this.source = move(source);
    }

    poll(): WatchRecord | null {
        return next(this.source);
    }
}

export function watchOpen(path: string, name: string, recursive: boolean): Watch {
    return new Watch(path, name, recursive);
}

export function watchNext(source: Watch): WatchRecord | null {
    return source.poll();
}
