import { Engine } from "./engine";

export class Sha256 {
    private state: Engine;

    constructor() {
        this.state = new Engine("sha256");
    }

    update(this: mut<Sha256>, data: Slice<uint8>): void {
        this.state.update(data);
    }

    digest(): uint8[32] {
        const bytes = this.state.digest();
        let result = new uint8[32]();
        for (let i: uint32 = 0; i < 32; i += 1) {
            result[i] = bytes[i];
        }
        return move(result);
    }
}

export function sha256(data: Slice<uint8>): uint8[32] {
    let state = new Sha256();
    state.update(data);
    return state.digest();
}
