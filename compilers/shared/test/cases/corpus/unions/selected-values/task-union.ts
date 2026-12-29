// Generated body 18
class K { n: int32; constructor(n: int32) { this.n = n; } }
class P { n: int32; constructor(n: int32) { this.n = n; } }

async function make(): Task<K | P> { return new K(98); }
async function forward(): Task<K | P> { return await make(); }
export async function run(): Task<int32> {
    const value = await forward();
    if (is<K>(value)) return value.n;
    return -1;
}
