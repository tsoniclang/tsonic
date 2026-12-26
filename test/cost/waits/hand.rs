pub fn items(count: i32) -> i64 {
    (0..count).filter(|i| i % 3 != 0).map(i64::from).sum()
}

async fn first(value: i32) -> i32 { value % 7 }
async fn second(value: i32) -> i32 { first(value).await + 1 }
async fn third(value: i32) -> i32 { second(value).await + 1 }
async fn fourth(value: i32) -> i32 { third(value).await + 1 }
async fn fifth(value: i32) -> i32 { fourth(value).await + 1 }

pub async fn nested(count: i32) -> i32 {
    let mut sum = 0;
    for i in 0..count { sum = sum % 1000 + fifth(i).await; }
    sum
}
