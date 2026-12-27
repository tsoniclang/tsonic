function change(q:mut<int32>):int32{q=3;return 3;}
export function run():int32{const m=new Mutex<int32>(3);using g=m.lock();g.value+=change(g.value);return g.value;}