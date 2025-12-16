import express from "express";
// اگر Node < 18 داری، npm i node-fetch نصب کن
import fetch from "node-fetch";  

const app = express();
app.use(express.static("public")); // فرانت داخل پوشه public

const CLIENT_ID = "apricot-pine-follower";
const CLIENT_SECRET = "aab5d66aefa6587cca43033beae5c64c00608832399f45555e71038067114a79d1c2328bf2d7557d8898bfde7bc32b815da00e825f948f67ce476043cf0ce653";
const REDIRECT_URI = "http://localhost:3000/callback";
const API_KEY = "eyJhbGciOiJSUzI1NiIsImtpZCI6InByaXZhdGVfa2V5XzIiLCJ0eXAiOiJKV1QifQ.eyJhcHBfc2x1ZyI6ImFwcmljb3QtcGluZS1mb2xsb3dlciIsImF1ZCI6InNlcnZpY2Vwcm92aWRlcnMiLCJleHAiOjE3NzA5MTg4NDUsImp0aSI6ImUxY2I4ZmZlLWQ5MTUtMTFmMC04ZmI4LTlhZmQwNjU3MDkzMyIsImlhdCI6MTc2NTczNDg0NSwiaXNzIjoiZGl2YXIiLCJzdWIiOiJhcGlrZXkifQ.gBFbf3U1BVnj5idIP3gJOl4tVP5vEs0ngbya0NS96OO58TxncCfsJSckBGbxlhADsa_lNRczpTxGnxFxQzy97ra3JOUrUoIfUjSxL9LFoFDgcxpNTX5pU3w4UeQnoI4bmwCi_9qmiBmOdD-CLz3K1aQ9T2NXT8RZTPNZio7XO0I2aPOJ9CFGaKh-0U6_hCvo7rppA_v4QS5JGgKoB6tPScPzrdzWuYY0bY1tWqdy2c-EH9HAxB-6TW--lMCrkKd-sbGBic-_r5sYJ8vk7RUjYKl4MMhRbLxau6Df9wPpiVDH0hLGzBX8qQJ1bUwtIJ5mXDgL1gICtL2rN4UZqs5PkA"; // جایگزین کن با API_KEY واقعی


let latestAccessToken = null;
let latestRefreshToken = null;

// مسیر ورود کاربر به دیوار
app.get("/auth/divar", (req, res) => {
  console.log("🚀 [AUTH] شروع فرآیند OAuth");
  const params = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    scope: "USER_PHONE USER_POSTS_GET offline_access",
    state: "random_state_123",
  });

  const authUrl = `https://oauth.divar.ir/oauth2/auth?${params}`;
  console.log("🔗 [AUTH] Redirect URI:", REDIRECT_URI);
  console.log("🔗 [AUTH] Auth URL:", authUrl);
  console.log("📝 [AUTH] Scopes:", "USER_PHONE USER_POSTS_GET POST_GET offline_access");
  
  res.redirect(authUrl);
});

// callback پس از ورود کاربر
app.get("/callback", async (req, res) => {
  console.log("🔔 [CALLBACK] درخواست دریافت شد");
  console.log("📋 [CALLBACK] Query Parameters:", JSON.stringify(req.query, null, 2));
  console.log("📋 [CALLBACK] URL کامل:", req.url);
  console.log("📋 [CALLBACK] تمام پارامترها:", Object.keys(req.query));
  
  const code = req.query.code;
  const error = req.query.error;
  const errorDescription = req.query.error_description;
  const state = req.query.state;
  
  if (error) {
    console.error("❌ [CALLBACK] خطا از OAuth:", error, errorDescription);
    return res.status(400).send(`خطا در احراز هویت: ${error} - ${errorDescription || ''}`);
  }
  
  if (!code) {
    console.error("❌ [CALLBACK] Authorization code موجود نیست");
    console.error("📋 [CALLBACK] تمام query params:", req.query);
    return res.status(400).send("Authorization code موجود نیست. لطفاً دوباره تلاش کنید.");
  }
  
  console.log("✅ [CALLBACK] Authorization code دریافت شد:", code.substring(0, 20) + "...");
  console.log("🔐 [CALLBACK] State:", state);

  try {
    // گرفتن access token و refresh token
    console.log("🔄 [CALLBACK] در حال دریافت access token...");
    console.log("🔗 [CALLBACK] Redirect URI استفاده شده:", REDIRECT_URI);
    
    const tokenResponse = await fetch("https://oauth.divar.ir/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: "authorization_code",
        redirect_uri: REDIRECT_URI,
      }).toString(),
    });

    console.log("📡 [CALLBACK] وضعیت پاسخ token:", tokenResponse.status, tokenResponse.statusText);
    
    const tokenData = await tokenResponse.json();
    console.log("📦 [CALLBACK] پاسخ token (بدون نمایش secret):", {
      ...tokenData,
      access_token: tokenData.access_token ? tokenData.access_token.substring(0, 20) + "..." : null,
      refresh_token: tokenData.refresh_token ? tokenData.refresh_token.substring(0, 20) + "..." : null,
    });

    if (!tokenData.access_token) {
      console.error("دریافت توکن ناموفق:", tokenData);
      return res.status(500).send("دریافت توکن ناموفق: " + JSON.stringify(tokenData));
    }

    latestAccessToken = tokenData.access_token;
    latestRefreshToken = tokenData.refresh_token;

    // گرفتن شماره کاربر
    const userRes = await fetch("https://open-api.divar.ir/v1/open-platform/users", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": API_KEY,
        "Authorization": `Bearer ${latestAccessToken}`,
      },
      body: "{}",
    });

    const userData = await userRes.json();
    if (!userData.phone_numbers) return res.status(500).send("شماره کاربر موجود نیست.");

    const phone = userData.phone_numbers[0];
    res.redirect(`/index.html?phone=${encodeURIComponent(phone)}`);

  } catch (err) {
    console.error("خطا در callback:", err);
    res.status(500).send("خطا در callback: " + err.message);
  }
});

// تابع کمکی برای تازه‌سازی توکن
async function refreshAccessToken() {
  if (!latestRefreshToken) throw new Error("Refresh token موجود نیست.");
  const res = await fetch("https://oauth.divar.ir/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: latestAccessToken,
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      grant_type: "refresh_token",
      redirect_uri: REDIRECT_URI,
      refresh_token: latestRefreshToken,
    }).toString(),
  });
  const data = await res.json();
  if (!data.access_token) throw new Error("تازه‌سازی توکن ناموفق: " + JSON.stringify(data));

  latestAccessToken = data.access_token;
  latestRefreshToken = data.refresh_token;
  return latestAccessToken;
}

// گرفتن لیست آگهی‌ها
app.get("/user-posts", async (req, res) => {
  if (!latestAccessToken) return res.status(400).send("ابتدا وارد شوید.");

  try {
    let token = latestAccessToken;
    // بررسی صحت توکن با یک درخواست تست
    const testRes = await fetch("https://open-api.divar.ir/v1/open-platform/finder/user-posts", {
      headers: { "x-api-key": API_KEY, "Authorization": `Bearer ${token}` },
    });

    if (testRes.status === 401) token = await refreshAccessToken();

    const listRes = await fetch("https://open-api.divar.ir/v1/open-platform/finder/user-posts", {
      headers: { "x-api-key": API_KEY, "Authorization": `Bearer ${token}` },
    });

    const listData = await listRes.json();
    res.json(listData.posts || []);

  } catch (err) {
    console.error(err);
    res.status(500).send("خطا در دریافت آگهی‌ها: " + err.message);
  }
});

// دریافت جزئیات هر پست کاربر
app.get("/post/:token", async (req, res) => {
  if (!latestAccessToken) return res.status(400).send("ابتدا وارد دیوار شوید");

  try {
    console.log("🔍 [SERVER] در حال دریافت جزئیات پست:", req.params.token);
    console.log("🔑 [SERVER] استفاده از Access Token:", latestAccessToken.substring(0, 20) + "...");
    
    const response = await fetch(
      `https://open-api.divar.ir/v1/open-platform/finder/post/${req.params.token}`,
      {
        headers: {
          "x-api-key": API_KEY,
          "Authorization": `Bearer ${latestAccessToken}`,
        },
      }
    );

    console.log("📡 [SERVER] وضعیت پاسخ API:", response.status, response.statusText);
    console.log("📋 [SERVER] هدرهای پاسخ:", Object.fromEntries(response.headers.entries()));

    if (!response.ok) {
      const errText = await response.text();
      console.error("❌ [SERVER] خطا از API دیوار:", response.status, errText);
      return res.status(response.status).send(errText);
    }

    const data = await response.json();
    console.log("✅ [SERVER] داده دریافت شده از API:", JSON.stringify(data, null, 2));
    console.log("📝 [SERVER] بررسی فیلد description در پاسخ:");
    console.log("  - data.description:", data.description);
    console.log("  - data.desc:", data.desc);
    console.log("  - data.text:", data.text);
    console.log("  - کلیدهای موجود:", Object.keys(data));
    
    res.json(data);
  } catch (err) {
    console.error("❌ [SERVER] خطا در دریافت جزئیات پست:", err);
    res.status(500).send("خطا در دریافت جزئیات پست: " + err.message);
  }
});



app.listen(3000, () => console.log("Server running on http://localhost:3000"));
