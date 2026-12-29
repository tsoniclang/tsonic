/** [lld]
 * Owns: The Rust backend command for project.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";

export function projectIssue(folder: string, output: string, start: boolean): string | null {
    design();
}

export const handbook = "https://tsonic.org/handbook/rust/build/";

export function setup(): string {
    design();
}

export class CargoImport {
    folder: string;
    producer: string;
    module: string;
    error: string;
    missing: string;

    constructor(folder: string, module: string) {
        design();
    }
}

export class CargoEdges {
    constructor(project: string) {
        design();
    }

    resolve(this: mut<CargoEdges>, folder: string, module: string): CargoImport {
        design();
    }
}
