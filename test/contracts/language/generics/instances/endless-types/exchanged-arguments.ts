import { Arc } from "common:arc";
export class Pair<A, B> { other: Arc<Pair<B, A>> | null; constructor() { this.other = null; } } export function f(x: Pair<int32, string>): void {}