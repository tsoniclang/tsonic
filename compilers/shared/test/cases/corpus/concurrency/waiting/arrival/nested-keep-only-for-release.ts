class View { n:borrow<int32,x>; @drop release(this:mut<View>):void{const k=this.n;} constructor(x:int32){this.n=x;} }
async function pause():Task<int32>{ return 42; }
export async function f(v:owned<View>, b:owned<boolean>):Task<int32>{
    const x:int32=1;
    try { if(b) return 1; } finally { try { const a:int32=0; } finally { await pause(); } }
    return 42;
}