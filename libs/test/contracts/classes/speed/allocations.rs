pub fn local_owner(n: u32) -> std::rc::Rc<u32> { std::rc::Rc::new(n) }
pub fn shared_owner(n: u32) -> std::sync::Arc<u32> { std::sync::Arc::new(n) }
pub fn mutex(n: u32) -> std::sync::Mutex<u32> { std::sync::Mutex::new(n) }
pub fn table(n: u32) -> std::collections::HashMap<u32, u32> {
    let mut result = std::collections::HashMap::with_capacity(1000);
    for i in 0..1000 { result.insert(i, n.wrapping_add(i)); }
    result
}
