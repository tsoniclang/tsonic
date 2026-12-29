const SLOW: boolean = false;
async function slow(): Task<int32> { throw new Error("unreachable"); }
export async function run(): Task<int32> {
    const answer = SLOW ? await slow() : 7;
    return answer;
    slow();
    await slow();
}