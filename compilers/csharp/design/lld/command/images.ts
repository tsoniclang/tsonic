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

/** [lld] Set CS8981 once for the owning project when retaining lowercase source names. Keep the other compiler diagnostics. */
export function imageTargets(
    images: Map<uint32, string>,
    digest: string | null,
    sources: Sources,
    folder: string,
    project: string,
): string {
    design();
}
