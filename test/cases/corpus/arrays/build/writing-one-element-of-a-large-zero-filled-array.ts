export function run(): uint32 {
    let values = new uint32[65536]();
    values[99] = 5;
    return values[0] + values[99] + values[65535];
}