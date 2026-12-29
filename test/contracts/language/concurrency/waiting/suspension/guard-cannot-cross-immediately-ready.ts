import { Mutex } from "common:mutex";

    
    class View {
        n: borrow<int32,x>;
        constructor(x:int32) { this.n=x; }
    }
    class Ticket { @finish end(this:owned<Ticket>):void {} }
    async function pause():Task<int32> { return 2; }

    async function f():Task<int32> { const m=new Mutex<int32>(1); let g=m.lock(); return await pause(); }export function main(): void {}