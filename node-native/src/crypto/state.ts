import { KeyObjectHandle } from "platform:crypto/state";
export {
    HashHandle, HmacHandle, CipherHandle, DecipherHandle, SignHandle, VerifyHandle, KeyObjectHandle
} from "platform:crypto/state";

export class KeyInput {
    value: KeyObjectHandle | null;

    constructor() {
        this.value = null;
    }
}

export type ScryptCost = {
    N: uint32 | null,
    r: uint32 | null,
    p: uint32 | null,
    maxmem: uint32 | null
};
