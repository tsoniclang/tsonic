pub fn sample(n: u32) -> u32 {
    let mut map = std::collections::HashMap::new();
    let mut sum = 0u32;
    for i in 1..=n {
        map.insert(i, i);
        sum += map[&i];
    }
    sum
}
