export function run(): int32 {
  let list: int32[] = [1, 2, 3]; list.add(list[0]); list.resize(list.count + 1, 0); list.remove(list.count - 1);
  let map = new Map<string, int32>(); map.set("a", 4); map.set("b", map["a"] + 1); map["a"] += map["b"];
  return list[3] * 10 + map["a"];
}