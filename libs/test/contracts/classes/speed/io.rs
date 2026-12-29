use std::os::fd::AsRawFd;

pub fn sample(n: u32) -> u32 {
    let stream = std::io::stdout();
    let mut sum = 0u32;
    for i in 1..=n {
        let held = stream.lock();
        sum += held.as_raw_fd() as u32 * i;
    }
    sum
}
