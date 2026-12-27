class View { n:borrow<int32,x>; constructor(x:int32){this.n=x;} }
async function pause():Task<int32>{ return 42; }
export async function f(v:owned<View>, b:owned<boolean>):Task<int32>{
    const x:int32=1;
    try { if(b) return 2; } finally { try { const a:int32=0; } finally { await pause(); } }
    v = new View(x); return v.n;
}
export async function run(b: boolean): Task<int32> { const n: int32 = 7; return await f(new View(n), b); }