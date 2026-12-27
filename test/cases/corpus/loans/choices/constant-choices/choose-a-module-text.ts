const fallback = "long enough for a real heap string";
function back(s:string,b:boolean): borrow<string,s> { return b ? s : fallback; }
export function run():string {const s="q"; const r:borrow<string>=back(s,false); return r + ":" + back(s,true);}