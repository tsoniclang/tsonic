
    
    class View {
        n: borrow<int32,x>;
        constructor(x:int32) { this.n=x; }
    }
    class Ticket { @finish end(this:owned<Ticket>):void {} }
    async function pause():Task<int32> { return 2; }

    async function f(cb:(v:owned<View>)=>View):Task<int32> {
        const y = await pause();
        const v = cb(new View(y));
        return v.n;
    }export function main(): void {}