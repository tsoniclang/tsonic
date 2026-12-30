interface R<U> {
    m(): int32;
}

type P = R<int32>;
type Q = R<string>;

class Both implements R<int32>, R<string> {
    m(): int32 {
        return 7;
    }
}

function call<T extends P & Q>(x: T): int32 {
    return x.m();
}

export function run(): int32 {
    let b: Both = new Both();
    return call<Both>(b) + 2;
}
