// LLD-crypto §3. Immutable keyed prefixes can start independent messages.
import { Engine } from "./engine";
import { blockSize } from "./names";
import { digest } from "./digest";

function prefix(name: string, key: Slice<uint8>, mask: uint8): Engine {
    const block = blockSize(name);
    let pad: uint8[] = [];
    pad.reserve(block);
    for (const byte of key) {
        pad.push(byte ^ mask);
    }
    while (pad.len() < block) {
        pad.push(mask);
    }
    let state = new Engine(name);
    state.update(pad);
    return move(state);
}

export class Mac {
    private readonly inner: Engine;
    private readonly outer: Engine;

    constructor(name: string, key: Slice<uint8>) {
        if (key.len() > blockSize(name)) {
            const short = digest(name, key);
            this.inner = prefix(name, short, 0x36);
            this.outer = prefix(name, short, 0x5c);
        } else {
            this.inner = prefix(name, key, 0x36);
            this.outer = prefix(name, key, 0x5c);
        }
    }

    start(): Engine {
        return this.inner.copy();
    }

    finish(message: Engine): uint8[] {
        let next = this.outer.copy();
        next.update(message.digest());
        return next.digest();
    }

    sign(data: Slice<uint8>): uint8[] {
        let message = this.start();
        message.update(data);
        return this.finish(message);
    }
}
