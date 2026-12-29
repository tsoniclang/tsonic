pub fn sample(n: u32) -> u32 {
    let row = [4u32, 5, 1];
    let at = 2;
    let mut sum = 0u32;
    for i in 1..=n {
        sum += row[at] * i;
    }
    sum
}
