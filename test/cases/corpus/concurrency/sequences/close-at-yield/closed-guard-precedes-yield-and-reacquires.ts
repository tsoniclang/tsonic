export function* sequence():Sequence<int32> {
    const m = new Mutex<int32>(41);
    { using g = m.lock(); g.value += 1; }
    yield 1;
    let n: int32;
    { using g = m.lock(); n = g.value; }
    yield n;
}
export function sequenceCollect(): int32[] {
    let values: int32[] = [];
    for (const value of sequence()) values.push(value);
    return move(values);
}