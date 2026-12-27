
    
    class View {
        n: borrow<int32,x>;
        constructor(x:int32) { this.n=x; }
    }
    class Ticket { @finish end(this:owned<Ticket>):void {} }
    async function pause():Task<int32> { return 2; }

    function send<T extends Sendable>(t:T):void {}
    function share<T extends Shareable>(t:T):void {}
function f(v:Shared<Task<int32>>):void { share<Shared<Task<int32>>>(v); }export function main(): void {}