class Words<N extends comptime<int32>> {
    static readonly value = N === 2 ? "hi" : "hello";
    static readonly other = Words.value + "!";
    read(): string { return Words.value; }
    readOther(): string { return Words.other; }
}
export function direct(): string { return new Words<2>().read() + ":" + new Words<5>().read(); }
export function through(): string { return new Words<2>().readOther() + ":" + new Words<5>().readOther(); }