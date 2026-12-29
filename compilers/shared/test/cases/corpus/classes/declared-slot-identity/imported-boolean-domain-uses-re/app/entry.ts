import type {Flag} from "./relay.js";const yes=pick<true>();const no=pick<false>();function pick<B extends comptime<Flag>>():boolean{return B;}export function main(): void {}
export function readYes():boolean{return yes;}
export function readNo():boolean{return no;}