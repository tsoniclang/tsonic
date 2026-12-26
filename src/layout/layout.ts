import { zeros } from "@base/identity/uint32-vector";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { Releasing } from "@program/targets/releasing";

// Native Rust fields and buffers destroy themselves. The shared graph adds
// hooks, their owning aggregates, hidden owners and recursive groups.
export class Layout {
    readonly releasing: Releasing;

    constructor(program: Program) {
        const bodies = new BodyList(program);
        const native = zeros(program.types.count());
        this.releasing = new Releasing(program, bodies, native);
    }
}
