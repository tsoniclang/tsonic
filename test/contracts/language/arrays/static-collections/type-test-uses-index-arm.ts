import { Index } from "common:index";
const arm:Index<3>|Index<4>|null=Index.from<4>(0);
const lower:boolean=is<Index<3>>(arm);
const exact:boolean=is<Index<4>>(arm);
export function main(): void {}
export function readLower():boolean{return lower;}
export function readExact():boolean{return exact;}