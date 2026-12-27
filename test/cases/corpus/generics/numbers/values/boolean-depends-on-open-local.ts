function negative<T extends int8 | uint8>(): boolean {
    const zero: T = 0; const signed = ~zero < zero;
    return signed ? true : false;
}
export function run(): boolean[] { return [negative<uint8>(), negative<int8>()]; }