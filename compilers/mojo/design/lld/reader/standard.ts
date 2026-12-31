import { design } from "../design.js";

export const pinned = "1.3.0";

export class SafeFunction {
    readonly module: string;
    readonly signature: string;
    readonly sentence: string;

    constructor(module: string, signature: string, sentence: string) {
        design();
    }
}

export function scalarCast(module: string, signature: string, version: string): boolean {
    design();
}

export function scalarKeep(module: string, signature: string, version: string): boolean {
    design();
}

export function needsNothing(module: string, signature: string, version: string): boolean {
    design();
}

export function independent(module: string, signature: string, version: string): boolean {
    design();
}
