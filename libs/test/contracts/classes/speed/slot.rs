pub fn sample(n: u32) -> u32 {
    thread_local! { static ROOT: std::rc::Rc<u32> = std::rc::Rc::new(1); }
    let mut sum = 0u32;
    for i in 1..=n {
        let held = ROOT.with(std::rc::Rc::clone);
        sum += *held * i;
    }
    sum
}
