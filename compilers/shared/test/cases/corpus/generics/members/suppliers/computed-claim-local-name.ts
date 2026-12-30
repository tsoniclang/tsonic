interface Add {
    read(): int32;
}
class Local implements Add {
    read(): int32 {
        return 8;
    }
}
function value<X extends Add>(x: X): int32 {
    return x.read();
}
export function run(): int32 {
    return value(new Local());
}
