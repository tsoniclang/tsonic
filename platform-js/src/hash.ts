import { createHash, type Hash } from "crypto";

export class Engine {
    private readonly state: Hash;

    constructor(algorithm: string) {
        this.state = createHash(algorithm);
    }

    private constructor(state: owned<Hash>) {
        this.state = move(state);
    }

    update(this: mut<Engine>, data: Slice<uint8>): void {
        this.state.update(data);
    }

    copy(): Engine {
        return new Engine(this.state.copy());
    }

    digest(): uint8[] {
        return this.state.copy().digest();
    }
}
