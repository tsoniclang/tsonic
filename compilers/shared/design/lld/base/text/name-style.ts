/** [lld]
 * Data and work: Split authored words on ASCII separators, case transitions and acronym boundaries.
 * Keep leading underscores and non-ASCII scalars. In snake case join a single capital prefix to
 * its adjacent word. Format in a single pass with one text builder and no per-word list.
 * Excludes: target roles, escaping, external names and collision resolution
 */

import { design } from "../../design.js";

export function pascalCase(text: string): string {
    design();
}

export function camelCase(text: string): string {
    design();
}

export function snakeCase(text: string): string {
    design();
}

export function upperSnakeCase(text: string): string {
    design();
}
