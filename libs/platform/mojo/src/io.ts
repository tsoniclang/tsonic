import type { Endpoint } from "service:io";

export {
    type File,
    adopt,
    file,
    Endpoint,
    Lease,
    standard,
    close,
    read,
    write,
    waitReady,
    acquire,
    descriptor,
} from "service:io";

export function same(left: Endpoint, right: Endpoint): boolean {
    return left.slot === right.slot && left.turn === right.turn;
}
