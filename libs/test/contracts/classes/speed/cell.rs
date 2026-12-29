pub fn sample(n: u32) -> u32 {
    let c = std::cell::Cell::new(0u32);
    let mut sum = 0u32;
    for i in 1..=n {
        c.set(i);
        sum += c.get();
    }
    sum
}
