import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { Engine } from "common:hash/engine";
import { Mac } from "common:hash/mac";

class Message {
    engine: Engine;
    readonly mac: Mac | null;
    finished: boolean;

    constructor(engine: owned<Engine>, mac: owned<Mac | null>) {
        this.engine = move(engine);
        this.mac = move(mac);
        this.finished = false;
    }

    checkOpen(): void {
        if (this.finished) throw new Error("ERR_CRYPTO_HASH_FINALIZED: Digest already called");
    }
}

// Each wrapper returned by update shares the original message. Only Hash.copy forks it.
export class HashHandle implements Copyable {
    private readonly message: Shared<Mutex<Message>>;

    constructor(engine: owned<Engine>, mac: owned<Mac | null>) {
        this.message = new Shared<Mutex<Message>>(new Mutex<Message>(new Message(move(engine), move(mac))));
    }

    update(data: Slice<uint8>): void {
        using guard = this.message.value.lock();
        guard.value.checkOpen();
        guard.value.engine.update(data);
    }

    snapshot(): HashHandle {
        using guard = this.message.value.lock();
        guard.value.checkOpen();
        return new HashHandle(guard.value.engine.copy(), null);
    }

    digest(): uint8[] {
        using guard = this.message.value.lock();
        if (guard.value.finished && guard.value.mac !== null) return [];
        guard.value.checkOpen();
        guard.value.finished = true;
        const mac: borrow<Mac | null> = guard.value.mac;
        if (mac !== null) return mac.finish(guard.value.engine);
        return guard.value.engine.digest();
    }
}
