import { design } from "../design.js";
import type { Sources } from "./source";
import type { Output } from "@command/output/output";
import type { ForeignLink } from "@source/external";

export function image(
    instance: string,
    link: ForeignLink,
    seen: mut<Map<string, string>>,
    output: mut<Output>,
): string | null {
    design();
}

export function imageTargets(
    images: Map<uint32, string>,
    digest: string | null,
    sources: Sources,
    folder: string,
    project: string,
): string {
    design();
}
