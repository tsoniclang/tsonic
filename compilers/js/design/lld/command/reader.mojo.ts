import { design } from "../design.js";
import { attr, native } from "lang:attributes";
import { InputBytes } from "@platform/input";

export function input(content: owned<uint8[]>): InputBytes {
    design();
}
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function program(): string;
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function runtime(): string;

export function pathTo(folder: string, path: string): string {
    design();
}

export class Reader {
    constructor() {
        design();
    }

    use(this: mut<Reader>, instance: string, folder: string, name: string, source: string | null): void {
        design();
    }

    name(this: mut<Reader>, name: string): void {
        design();
    }
    member(this: mut<Reader>, name: string): void {
        design();
    }

    site(this: mut<Reader>, id: string, instance: string, module: string, name: string): void {
        design();
    }

    read(this: mut<Reader>, folder: string): void {
        design();
    }
    link(this: mut<Reader>, folder: string): void {
        design();
    }

    next(this: mut<Reader>): boolean {
        design();
    }

    word(): string {
        design();
    }
    text(position: uint32): string {
        design();
    }

    maybe(position: uint32): string | null {
        design();
    }

    number(position: uint32): float64 {
        design();
    }

    truth(position: uint32): boolean {
        design();
    }

    form(position: uint32): string {
        design();
    }
}
