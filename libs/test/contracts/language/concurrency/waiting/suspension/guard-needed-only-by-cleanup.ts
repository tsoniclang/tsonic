import { Mutex } from "common:mutex";

    
    class View {
        n: borrow<int32,x>;
        constructor(x:int32) { this.n=x; }
    }
    class Ticket { @finish end(this:owned<Ticket>):void {} }
    async function pause():Task<int32> { return 2; }

    function* f():Sequence<int32> { const m=new Mutex<int32>(1); let g=m.lock(); yield 1; }export function main(): void {}