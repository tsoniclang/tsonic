pub fn sample(n: u32) -> u32 {
    let mut seen = std::collections::HashSet::new();
    let mut sum = 0u32;
    for i in 1..=n {
        seen.insert(i);
        if seen.contains(&i) { sum += i; }
    }
    sum
}
