pub fn sample(n: u32) -> u32 {
    let lock = std::sync::Mutex::new(0u32);
    let mut sum = 0u32;
    for i in 1..=n {
        let mut v = lock.lock().unwrap();
        *v += 1;
        sum += *v;
    }
    sum
}
