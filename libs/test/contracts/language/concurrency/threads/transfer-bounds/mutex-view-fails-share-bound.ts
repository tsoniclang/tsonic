import { Mutex } from "common:mutex";

    
    class View {
        n: borrow<int32,x>;
        constructor(x:int32) { this.n=x; }
    }
    class Ticket { @finish end(this:owned<Ticket>):void {} }
    async function pause():Task<int32> { return 2; }

    function send<T extends Send>(t:T):void {}
    function share<T extends Sync>(t:T):void {}
function f(v:Mutex<View>):void { share<Mutex<View>>(v); }export function main(): void {}