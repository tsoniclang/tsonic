import { Set } from "common:collections";
export function run(): uint32 {
    let seen = new Set<int32>();
    seen.reserve(4);
    let points: uint32 = 0;
    if (seen.insert(5)) points += 1;
    if (!seen.insert(5)) points += 10;
    if (seen.insert(-5)) points += 100;
    if (seen.contains(-5)) points += 1000;
    if (seen.remove(5)) points += 10000;
    if (!seen.remove(5)) points += 100000;
    points += seen.len() * 1000000;
    seen.clear();
    return points + seen.len();
}