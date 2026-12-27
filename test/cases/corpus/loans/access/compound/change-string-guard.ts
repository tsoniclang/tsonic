function change(q:mut<string>):string{q="ab";return "ab";}
export function run():string{const m=new Mutex<string>("ab");using g=m.lock();g.value+=change(g.value);return g.value;}