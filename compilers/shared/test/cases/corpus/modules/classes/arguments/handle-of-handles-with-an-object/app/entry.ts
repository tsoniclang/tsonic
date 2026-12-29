import { List } from "lib";
class Camera { readonly n: int32; constructor(n: int32) { this.n = n; } }
export function run(): void { const l = new List<List<Camera>>(); }