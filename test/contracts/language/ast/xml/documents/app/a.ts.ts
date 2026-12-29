import { xml } from "./xml.ts";
type Entry = { text:string, id:int32 };
type Page = { tags:string[], active:boolean, entry:Entry };
type Book = { n:int64, entries:Entry[] };
type Words = { words:string[] };
type TextBox = { body:string };
export function nested():string { const x:Page = {tags:["A","B"],active:true,entry:{text:"a & b",id:2}}; return xml<Page>(x); }
export function repeat():string { const x:Book = {n:9007199254740993,entries:[{id:1,text:"one"},{id:2,text:"two"}]}; return xml<Book>(x); }
export function empty():string { const x:Words = {words:[]}; return xml<Words>(x); }
export function characters():string { const x:TextBox = {body:"“é”😀<&>\"'\r\n"}; return xml<TextBox>(x); }
export function brackets():string { const x:TextBox = {body:"]]>&amp;"}; return xml<TextBox>(x); }