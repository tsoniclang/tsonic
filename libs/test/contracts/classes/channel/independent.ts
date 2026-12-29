import { replace } from "lang:storage";
type Item<T> = { value: T };

class Mail<T> {
    private pending: Item<T> | null;
    private closed: boolean;
    constructor() {
        this.pending = null;
        this.closed = false;
    }
    send(this: mut<Mail<T>>, x: owned<T>): void {
        if (this.closed || this.pending !== null) {
            throw new Error("Unavailable");
        }
        this.pending = { value: move(x) };
    }
    receive(this: mut<Mail<T>>): Item<T> | null {
        return replace(this.pending, null);
    }
    close(this: mut<Mail<T>>): void {
        this.closed = true;
    }
}
export function main(): void {
    let box = new Mail<uint32 | null>();
    box.send(null);
    box.close();
    const msg = box.receive();
    if (msg === null || msg.value !== null || box.receive() !== null) {
        throw new Error("Drain");
    }
}
