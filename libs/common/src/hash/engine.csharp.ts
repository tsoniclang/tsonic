import { Mutex } from "../mutex";
import { toUppercase } from "../text";
// LLD-crypto §6. A handle is created or cloned here and never lent out.
import { Console } from "System";
import { HashAlgorithmName, IncrementalHash } from "System.Security.Cryptography";
import { Send } from "lang:capabilities";
import { drop } from "lang:classes";

import { Unsafe } from "lang:unsafe";
import { blockSize } from "./names";

// Only the owning mutex transfers State. All operations on a live handle
// run under that mutex. A clone owns a distinct handle and lifetime.
class State implements Unsafe<Send> {
    private readonly hash: IncrementalHash;
    private readonly limit: uint64;
    private length: uint64;

    constructor(algorithm: string) {
        this.limit = blockSize(algorithm) === 64 ? 0x1fff_ffff_ffff_ffff : 0xffff_ffff_ffff_ffff;
        this.length = 0;
        this.hash = IncrementalHash.CreateHash(new HashAlgorithmName(algorithm.toUppercase()));
    }

    private constructor(hash: owned<IncrementalHash>, limit: uint64, length: uint64) {
        this.limit = limit;
        this.length = length;
        this.hash = move(hash);
    }

    update(this: mut<State>, data: Slice<uint8>): void {
        const count = uint64(data.len());
        if (count > this.limit - this.length) {
            throw new Error("Hash input is too long");
        }
        this.hash.AppendData(data);
        this.length += count;
    }

    copy(): State {
        return new State(this.hash.Clone(), this.limit, this.length);
    }

    digest(): uint8[] {
        return this.hash.GetCurrentHash().toList();
    }

    @drop
    dispose(this: mut<State>): void {
        try {
            this.hash.Dispose();
        } catch (error) {
            // A worker cannot call the program thread's uncaught handler.
            try {
                Console.Error().WriteLine("IncrementalHash.Dispose failed. " + error.message);
            } catch {
                return;
            }
        }
    }
}

export class Engine {
    private readonly state: Mutex<State>;

    constructor(algorithm: string) {
        this.state = new Mutex<State>(new State(algorithm));
    }

    private constructor(snapshot: owned<State>) {
        this.state = new Mutex<State>(move(snapshot));
    }

    copy(): Engine {
        let guard = this.state.lock();
        return new Engine(guard.value.copy());
    }

    update(this: mut<Engine>, data: Slice<uint8>): void {
        let guard = this.state.lock();
        guard.value.update(data);
    }

    digest(): uint8[] {
        let guard = this.state.lock();
        return guard.value.digest();
    }
}
