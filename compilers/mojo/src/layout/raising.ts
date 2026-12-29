import { zeros } from "@base/identity/uint32-vector";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { uint32 } from "@platform/core";
import type { ExternalId } from "@core/storage/key";

export class NativeCalls {
    nonraising: Uint32Vector;
    constructor(count: uint32) {
        this.nonraising=zeros(count);
    }
    raises(id: ExternalId): boolean {
        return this.nonraising.at(id.position)===0;
    }
}
