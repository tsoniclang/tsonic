import { Mutex } from "common:mutex";
function change(q:mut<string>):string{q="ab";return "ab";}
export function run():string{const m=new Mutex<string>("ab");let g=m.lock();g.value+=change(g.value);return g.value;}