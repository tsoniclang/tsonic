import { Arc } from "common:arc";

    
    class View {
        n: borrow<int32,x>;
        constructor(x:int32) { this.n=x; }
    }
    class Ticket { @finish end(this:owned<Ticket>):void {} }
    async function pause():Task<int32> { return 2; }

    function send<T extends Send>(t:T):void {}
    function share<T extends Sync>(t:T):void {}
function f(v:Arc<Task<int32>>):void { share<Arc<Task<int32>>>(v); }export function main(): void {}