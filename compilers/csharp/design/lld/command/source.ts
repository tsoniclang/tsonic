import { design } from "../design.js";
import type { Inputs } from "../reader/packages/record";
import type { Reader } from "../reader/describe";
import type { Question, Use } from "@command/project/question";
import { RawSources } from "./raw";
import type { Providers } from "./providers";

export function moduleKey(use: Use): string {
    design();
}

export class Sources {
    inspector: string | null;
    generated: string;
    preserveNames: boolean;
    extra: string[];
    raw: RawSources;

    constructor() {
        design();
    }

    prepare(this: mut<Sources>, question: Question): void {
        design();
    }

    open(this: mut<Sources>, question: Question, inputs: Inputs, providers: mut<Providers>, reader: mut<Reader>): void {
        design();
    }
}
