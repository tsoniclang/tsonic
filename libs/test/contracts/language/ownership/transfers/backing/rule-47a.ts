import { Arc } from "common:arc";
class View { n: borrow<string, n>; constructor(n: string) { this.n = n; } }
class Title { n: string; constructor(n: string) { this.n = n; } }
export function run(): void { let a = `a${1}`; let b = `b${2}`; const h = new Arc<Title>(new Title(a)); }