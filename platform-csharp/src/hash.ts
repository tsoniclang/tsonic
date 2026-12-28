import { CryptographicOperations, HashAlgorithmName, IncrementalHash } from "System.Security.Cryptography";

class Provider {
    readonly state: IncrementalHash;

    constructor(state: owned<IncrementalHash>) {
        this.state = move(state);
    }

    @drop dispose(this: mut<Provider>): void { this.state.Dispose(); }
}

export class Engine {
    private readonly provider: Provider;

    constructor(algorithm: string) {
        this.provider = new Provider(IncrementalHash.CreateHash(new HashAlgorithmName(algorithm.upper())));
    }

    private constructor(state: owned<IncrementalHash>) {
        this.provider = new Provider(move(state));
    }

    update(this: mut<Engine>, data: Slice<uint8>): void {
        this.provider.state.AppendData(data);
    }

    copy(): Engine { return new Engine(this.provider.state.Clone()); }

    digest(): uint8[] { return this.provider.state.GetCurrentHash().toList(); }
}

export function equal(a: Slice<uint8>, b: Slice<uint8>): boolean {
    return CryptographicOperations.FixedTimeEquals(a, b);
}
