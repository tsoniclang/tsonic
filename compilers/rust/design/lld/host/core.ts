/** [lld]
 * Owns: Rust host support for core.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";

export type { uint32, int32, float64, borrow, mut, owned, origins, Copy as ImplicitlyCopyable };
export { move, is };
export { Error };

export function isUint32(_value: uint32): boolean {
    design();
}

export function invalidRange(message: string): never {
    design();
}
