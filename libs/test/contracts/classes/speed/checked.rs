pub fn sample(n: u32) -> u32 {

    let mut sum = 0u32;
    for i in 1..=n {
        sum = sum.checked_add(i).unwrap();
    }
    sum
}
