import { CryptographicOperations, HashAlgorithmName, IncrementalHash } from "System.Security.Cryptography";

// A copy borrows the source only until Clone returns. No two Engines
// own the same provider, including when the first update is empty.
export class Engine {
    private readonly state: IncrementalHash;

    constructor(source: string | Engine) {
        if (is<string>(source)) {
            this.state = IncrementalHash.CreateHash(new HashAlgorithmName(source.upper()));
        } else {
            this.state = source.state.Clone();
        }
    }

    @drop dispose(this: mut<Engine>): void {
        this.state.Dispose();
    }

    update(this: mut<Engine>, data: Slice<uint8>): void {
        // AppendData consumes this initialized byte span during the call.
        unsafe(() => this.state.AppendData(data));
    }

    copy(): Engine { return new Engine(this); }

    digest(): uint8[] { return this.state.GetCurrentHash().toList(); }
}

export function equal(a: Slice<uint8>, b: Slice<uint8>): boolean {
    // FixedTimeEquals reads both bounds-checked spans synchronously.
    return unsafe(() => CryptographicOperations.FixedTimeEquals(a, b));
}
