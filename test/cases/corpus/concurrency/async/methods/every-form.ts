async function pause(): Task<int32> { return 1; }
class Store { n: int32; constructor() { this.n = 2; }
async load(): Task<int32> { const own = this.n; return own + await pause(); }
private async part(): Task<int32> { return await pause(); }
static async first(): Task<int32> { return await pause(); }
async take(this: owned<Store>): Task<int32> { const more = await pause(); return this.n + more; }
async change(this: mut<Store>): Task<void> { this.n = 3; await pause(); }
async all(): Task<int32> { const a = this.part(); return await move(a); } }
export async function run(): Task<int32> { let store = new Store(); await store.change(); return await store.load() + await Store.first() + await store.all() + await move(store).take(); }