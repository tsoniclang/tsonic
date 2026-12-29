import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";

    
    class View {
        n: borrow<int32,x>;
        constructor(x:int32) { this.n=x; }
    }
    class Ticket { @finish end(this:owned<Ticket>):void {} }
    async function pause():Task<int32> { return 2; }

    function send<T extends Send>(t:T):void {}
    function share<T extends Sync>(t:T):void {}

        function f(value:int32, guard:Mutex<int32>, cell:Arc<Atomic<int32>>):void {
            send(value); send(guard); share(guard); send(cell); share(cell);
        }
        async function g(x:int32):Task<int32> {
            const v=new View(x);
            const before=v.n;
            const y=await pause();
            return before+y;
        }
    export function main(): void {}