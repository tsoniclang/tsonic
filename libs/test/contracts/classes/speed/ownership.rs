pub fn sample(n: u32) -> u32 {
    let mut a = 0;
    let mut sum = 0u32;
    for i in 1..=n {
        sum += std::mem::replace(&mut a, i);
    }
    sum + a
}
