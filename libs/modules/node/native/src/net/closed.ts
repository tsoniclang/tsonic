import { EventSubscription } from "../events";
import { Wake } from "common:tasks/completion";

// One listener and wake per pending call. Starting a wait never starts a close.
export class CloseWait {
    readonly ready: Wake;

    constructor() {
        this.ready = new Wake();
    }

    async wait(subscription: owned<EventSubscription>): Task<void> {
        try {
            await this.ready.wait();
        } finally {
            subscription.close();
        }
    }
}
