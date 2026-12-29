import { design } from "../design.js";
import type { Providers } from "./providers";
import { Output } from "@command/output/output";

export function setup(library: boolean): string {
    design();
}

export function projectsAt(folder: string): string[] {
    design();
}

export function projectPath(folder: string, library: boolean): string {
    design();
}

export function projectCode(message: string): string {
    design();
}

export function projectIssue(message: string): string {
    design();
}

export function projectReady(
    folder: string,
    library: boolean,
    providers: mut<Providers>,
    output: mut<Output>,
): string | null {
    design();
}
