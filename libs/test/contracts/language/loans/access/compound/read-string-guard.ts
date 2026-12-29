import { Mutex } from "common:mutex";
export function run():string{const m=new Mutex<string>("ab");let g=m.lock();g.value+=g.value;return g.value;}