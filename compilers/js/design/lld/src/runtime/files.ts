import { design } from "../../design.js";
import type { mut, uint32 } from "@platform/core";
import { type RuntimeFile } from "./catalog.js";

export class RuntimeFiles {
    constructor() {
        design();
    }

    use(this: mut<RuntimeFiles>, file: RuntimeFile): void {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): string {
        design();
    }
}
