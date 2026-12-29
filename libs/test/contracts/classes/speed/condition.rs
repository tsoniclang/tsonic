pub fn sample(n: u32) -> u32 {
    let cv = std::sync::Condvar::new();
    let mut sum = 0u32;
    for i in 1..=n {
        cv.notify_one();
        sum += i;
    }
    sum
}
