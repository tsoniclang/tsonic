function make(s:string):()=>string{return ()=>s;}
export function run():string{const name="ok";const f=make(name);return f();}