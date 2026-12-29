import { keep } from "../subscriptions/kept.mjs";

// Retain the platform handle only while it is pending. In particular,
// Node's refresh() could otherwise restart an already fired timeout.
export class NativeTimer {
    timer = null;
    cancelled = false;

    constructor(clear, callback) {
        this.call = keep(callback);
        this.clear = clear;
    }

    isClosed() {
        return this.timer === null;
    }

    cancel() {
        if (this.timer !== null) {
            this.clear(this.timer);
        }
        this.timer = null;
        this.cancelled = true;
        this.call.end();
    }

    once() {
        return () => {
            this.timer = null;
            try {
                this.call();
            } finally {
                this.call.end();
            }
        };
    }
}
