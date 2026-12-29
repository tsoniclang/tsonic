type Answer = int32 | string;
function amount(value: Answer): int32 { return is<int32>(value) ? value : 9; }
class Choice<N extends comptime<int32>> {
    static readonly value: Answer = N === 2 ? N : "large";
    static readonly other = amount(Choice.value) + 2;
    read(): int32 { return amount(Choice.value); }
    readOther(): int32 { return Choice.other; }
}
export function direct(): int32 { return new Choice<2>().read() * 100 + new Choice<5>().read(); }
export function through(): int32 { return new Choice<2>().readOther() * 100 + new Choice<5>().readOther(); }