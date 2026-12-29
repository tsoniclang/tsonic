export function run(i:uint32):int32 {
    let values=new (int32|null)[2]();
    let numbers=new int32[2]();
    let flags=new boolean[2]();
    values[1]=5;
    return flags[i] ? 0 : numbers[i]+(values[i]??9);
}