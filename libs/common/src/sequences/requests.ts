import { Copy } from "lang:capabilities";

// The caller owns its queue. Only an admitted request may resume a producer.
export class Admitted implements Copy {}
export class Busy implements Copy {}
export class Exhausted implements Copy {}
export type Admission = Admitted | Busy | Exhausted;

export class Requests {
    private outstanding: boolean;
    private ended: boolean;

    constructor() {
        this.outstanding = false;
        this.ended = false;
    }

    request(this: mut<Requests>): Admission {
        if (this.ended) {
            return new Exhausted();
        }
        if (this.outstanding) {
            return new Busy();
        }
        this.outstanding = true;
        return new Admitted();
    }

    // False leaves the result to the closing path. The producer keeps its
    // own item slot until the checked delivery actually moves the item.
    private answer(this: mut<Requests>, terminal: boolean): boolean {
        if (this.ended) {
            return false;
        }
        if (!this.outstanding) {
            throw new Error("No outstanding sequence request");
        }
        this.outstanding = false;
        this.ended = terminal;
        return true;
    }

    item(this: mut<Requests>): boolean {
        return this.answer(false);
    }

    // Either exhaustion or a failed request consumes the producer.
    finish(this: mut<Requests>): boolean {
        return this.answer(true);
    }

    // The winner runs the recorded close edge after this call returns.
    close(this: mut<Requests>): boolean {
        if (this.ended) {
            return false;
        }
        this.ended = true;
        this.outstanding = false;
        return true;
    }
}
