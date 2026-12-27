type Pair = { first: int32; child: Promise<int32> };
async function inner(): Promise<int32> { return 7; }
async function outer(): Task<Pair> { return { first: 3, child: inner() }; }
export async function run(): Task<int32> {
    const pair: Promise<Pair> = outer();
    const { first, child } = await move(pair);
    const second = await move(child);
    return first * 10 + second;
}