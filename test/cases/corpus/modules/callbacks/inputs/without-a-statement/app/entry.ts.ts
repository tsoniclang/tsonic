import { type Runs, take } from "./native.ts";
class One implements Runs { constructor() { } run(): void { } }
export function f(): void { take(new One()); }