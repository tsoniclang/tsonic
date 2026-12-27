function put(a:mut<int32>,v:int32):borrow<int32,v>{a=v;return v;}
export function run():int32{const m=new Mutex<int32>(3);using g=m.lock();put(g.value,g.value);return g.value;}