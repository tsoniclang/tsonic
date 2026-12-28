import type { HeaderSnapshot } from "../http/headers";
import { WaiterSet } from "../stream/state";

export class StreamResponseState {
    headers: HeaderSnapshot | null;
    failure: string | null;
    waiters: WaiterSet;

    constructor() {
        this.headers = null;
        this.failure = null;
        this.waiters = new WaiterSet();
    }
}
