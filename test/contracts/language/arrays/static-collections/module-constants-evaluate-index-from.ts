import { Index } from "common:index";
const zero:boolean=is<Index<4>>(Index.from<4>(0));
const three:boolean=is<Index<4>>(Index.from<4>(3));
const four:boolean=is<Index<4>>(Index.from<4>(4));
const empty:boolean=is<Index<0>>(Index.from<0>(0));
export function main(): void {}
export function readZero():boolean{return zero;}
export function readThree():boolean{return three;}
export function readFour():boolean{return four;}
export function readEmpty():boolean{return empty;}