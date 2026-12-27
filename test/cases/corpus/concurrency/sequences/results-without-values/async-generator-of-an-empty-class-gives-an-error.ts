class Box {}
export async function* run(): AsyncSequence<Box> { throw new Error("none"); }