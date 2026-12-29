/** [lld]
 * Data and work: Logical segments and relative source suffix
 * Excludes: crossing a package root
 */

import { design } from "../../design.js";

export function relative(text: string): boolean {
    design();
}

export function validPackagePath(text: string): boolean {
    design();
}

export function validEnding(ending: string): boolean {
    design();
}

export function nativePath(text: string, ending: string | null): boolean {
    design();
}

export function validMapping(text: string, ending: string | null): boolean {
    design();
}

export function sourcePath(importer: string, text: string, native: boolean): string | null {
    design();
}
