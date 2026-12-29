import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { WatchTransfer, WatchRecord, watchOpen as register, watchNext as poll } from "service:transfer";
import { Endpoint } from "../io";
import { adopt } from "../transfer";

export type { WatchRecord } from "service:transfer";

export class Watch {
    private readonly registration: WatchTransfer;
    readonly port: Endpoint;

    constructor(registration: owned<WatchTransfer>) {
        this.port = adopt(new SafeFileHandle(int64(registration.port), true));
        this.registration = move(registration);
    }

    next(): WatchRecord | null {
        return poll(this.registration.state);
    }
}

export function watchOpen(path: string, name: string, recursive: boolean): Watch {
    return new Watch(register(path, name, recursive));
}

export function watchNext(source: Watch): WatchRecord | null {
    return source.next();
}
