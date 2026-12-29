import { Index } from "common:index";
export function inside(value:uint32):boolean{return Index.from<4>(value)!==null;}
export function none(value:uint32):boolean{return Index.from<0>(value)!==null;}