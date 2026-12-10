# 航班查詢：在 iPhone 上接上 TDX

這一頁查的是交通部「運輸資料流通服務平臺」（TDX）的航空定期時刻表。金鑰只放在 GitHub，不會寫進網頁。沒有金鑰時，打開 https://atreet.github.io/silver-enigma/flights/ 會看到「尚未載入航班資料」。可以點「示範資料」看畫面，那不是真實航班。

下面每一步都用 iPhone 的 Safari 就能做完。

## 1. 註冊 TDX

1. 打開 https://tdx.transportdata.tw
2. 點註冊，身分選「一般會員」。
3. 用會收到信的電子郵件，並完成信裡的驗證。信有時在垃圾郵件。
4. 有台灣手機就依畫面完成手機驗證，送出後可以立刻登入。
5. 登入後打開會員中心的資料服務，或直接打開 https://tdx.transportdata.tw/user/dataservice/key
6. 建立一把 API 金鑰（最多三把）。畫面上會有 **Client Id** 和 **Client Secret**。
7. 先把這兩段貼到 iPhone 的「備忘錄」，等下要貼進 GitHub。Client Secret 只在建立當下完整顯示，離開前記下來。
8. 航空定期時刻表屬於基礎服務。一般會員註冊後就可以用。若畫面要求選方案，選包含基礎服務的那一項。

不要把 Client Id 或 Client Secret 貼到聊天、網頁原始碼或這個倉庫的檔案裡。

## 2. 把金鑰放進 GitHub

1. 用 Safari 打開這個網址（要先登入有權限改這個倉庫的 GitHub 帳號）：
   https://github.com/ATREET/silver-enigma/settings/secrets/actions
2. 若手機把選單收起來：倉庫頁面點右上角選單，進 **Settings**，再進 **Secrets and variables**，再進 **Actions**。
3. 點 **New repository secret**。
4. Name 填 `TDX_CLIENT_ID`（大小寫要一樣）。Secret 貼上 Client Id。按 **Add secret**。
5. 再點一次 **New repository secret**。Name 填 `TDX_CLIENT_SECRET`。Secret 貼上 Client Secret。按 **Add secret**。

兩個名字必須剛好是 `TDX_CLIENT_ID` 和 `TDX_CLIENT_SECRET`。少一個的話，更新會直接結束，不會改班表，也不會報錯。

## 3. 手動跑一次

1. 打開 https://github.com/ATREET/silver-enigma/actions/workflows/flights-schedule.yml
2. 點 **更新航班班表**。
3. 點右邊的 **Run workflow**。分支維持 `main`，再點綠色的 **Run workflow**。
4. 等它轉完。成功的話會多一個提交，訊息是 `Update flight schedules from TDX`。
5. 用 Safari 打開 https://atreet.github.io/silver-enigma/flights/ 。若還是舊畫面，下拉重新整理一次。頁面上方會出現更新時間，以及班表實際收到哪一天。

之後每天台北時間凌晨 3 點會再抓一次。TDX 的定期班表常常只到這一季結束（IATA 航季），所以選「6 個月」時，畫面上會寫班表收到哪一天；超過那天就沒有資料，不是程式漏掉。

## 4. 加到主畫面

在航班那一頁點 Safari 的「分享 → 加入主畫面」。圖示名稱是「航班」。它用自己的 Service Worker（快取名稱 `flights-v1`），不會改鋼琴或計分板。

## 沒有跑起來時

- Actions 變成紅色，並寫「沒有讀到密鑰 TDX_CLIENT_SECRET」：Client Id 有讀到，Client Secret 沒有。回到密鑰頁，刪掉舊的那一筆，再新增一筆，Name 剛好是 `TDX_CLIENT_SECRET`，值整段貼上 Client Secret。兩個都缺時，訊息會同時寫出兩個名字。
- Actions 寫 invalid_client：TDX 拒絕這組金鑰。到會員中心重新複製，再整段貼回 GitHub。
- Actions 寫 HTTP 429：TDX 說這一時段的呼叫次數滿了。等十幾分鐘再按一次 Run workflow。這不是金鑰名字錯誤。
- Actions 紅色失敗：打開那一次的紀錄。常見是 Client Secret 複製不完整，或 TDX 帳號還沒驗證完。改掉密鑰後再 Run workflow 一次。
- 頁面仍寫尚未載入：確認失敗那次沒有把空檔蓋掉（程式遇到 0 筆會保留舊檔）。成功的提交要等 GitHub Pages 更新，通常幾分鐘。
