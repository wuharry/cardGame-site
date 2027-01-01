# 玩家管理頁

## 各國流量與遊玩

在 `/admin#analytics` 的「Demo 營運快照」切換今天、昨天、近 7 天，日期採台北時間。資料來自 Vercel 的 [x-vercel-ip-country](https://vercel.com/docs/headers/request-headers#x-vercel-ip-country)。這是網路出口所在的國家或地區，VPN 會影響判斷。無法辨識時顯示「未知」。啟用前沒有可回填的來源資料。

| 指標 | 統計方式 |
|---|---|
| 訪客 | 瀏覽器開啟公開頁面時，以獨立隨機碼去重。代碼有效 7 天，清除儲存、私密模式或代碼更新會重算。原本的「官網造訪」另按 30 分鐘工作階段計數 |
| 下載點擊 | 四平台直接連結的點擊次數。排除 itch.io 備援頁。無法據此得知檔案是否下載完畢 |
| 啟動／素材就緒／完成教學／實際對戰 | 新版遊戲開啟統計的匿名安裝數，各欄獨立去重。教學包含離線先行教學。對戰在本機戰場載入或連線同步後計入，排除練習、專服程序、內部測試裝置。玩家可以跳過教學或跨日，四欄不必逐欄遞減 |

網站與遊戲不共用識別碼。遊戲端會先將匿名安裝 ID 加上用途前綴再雜湊，沒有傳送玩家帳號、權杖或牌組。閘道只轉送白名單欄位。應用統計不保存 IP、城市與原始網址。資料庫只保存每日去重摘要、兩碼地區、階段旗標及加總的下載點擊。首筆有效回報會清除 7 天前的摘要。跨區裝置按期間內第一個已知地區歸類。瀏覽器的 DNT、GPC 以及遊戲的關閉統計選項都會阻止回報。

### 啟用與撤回

1. 在遊戲資料庫有 `20261214_internal_installs.sql` 和官網 `20261216_site_traffic.sql` 後，套用官網的 `deploy/20270101_country_traffic.sql`。讀取沿用管理員與 MFA 權限。回歸檔 `deploy/country_traffic_regression.sql` 只在拋棄式測試庫執行。
2. 在正式站設定獨立的伺服器端 `DECKMARCH_TRAFFIC_KEY`，使用 32 至 256 位元組的高熵隨機 ASCII 字串。禁止使用 NEXT_PUBLIC 前綴或 service-role。由受信任的管理工具以參數綁定寫入該字串的 SHA-256 十六進位摘要。不要把金鑰寫進 SQL、瀏覽器、遊戲或版控。

```sql
insert into tcg_private.country_ingest(key_hash)
values(decode($1,'hex'))
on conflict(singleton) do update set key_hash=excluded.key_hash;
```

3. 先發布網站，再發布遊戲。以測試流量確認六欄更新。舊版遊戲只會更新原有統計。匿名統計可能受網路或阻擋工具影響，不能當作付費或獎勵依據。
4. 移除伺服器設定並重新發布網站可停用國家寫入，網站回到原統計 RPC。若需輪替金鑰，舊摘要與新摘要不可併為同一裝置，應選在統計週期交界並標記數字可能重複。若舊版後台仍在使用，擴充欄位不影響原有回傳欄位。

2026-11-21 維護：逐卡統計補上預設分母、少量樣本、散佈圖鍵盤／選單操作、未套用篩選提示及手機橫向閱讀。缺少存活樣本不再判為死亡；提醒文字僅提供調查方向。版本與資安修復、驗收和正式 SQL 界線見[本輪紀錄](security-20261121.md)。

`/admin` 是正式 Supabase 玩家資料的管理入口，與官網一起部署到既有 Vercel 專案。

- 一般登入使用已授權的 Email、管理帳號密碼和驗證 App。通過後同一瀏覽器會記住登入，閒置七天或登出後需重新驗證。
- 每次 RPC 由資料庫查驗管理者名單；頁面可被開啟不代表能讀取玩家資料。
- API 檔案只包含公開 publishable 設定，不包含 service-role／secret key。
- 權威 SQL、安裝與操作限制位於遊戲 repo `deploy/account/20261013_admin_console.sql`、`deploy/admin/README.md`。
- 查看註冊／驗證／最近登入、收藏、包券、新手剩額、抽卡與對局紀錄、最近通過入場驗證的牌組。
- 可補發包券／正式卡、停權／恢復新對戰；操作需填原因，使用 UUID 收據防重複。
- 未確認的操作意圖存在 sessionStorage，以管理者帳號 ID 分開；重新登入後重試同一筆，操作紀錄中不存 token。
- 管理後台不提供代刪玩家帳號；玩家可從 `/account/delete` 或遊戲帳號管理自行驗證信箱並確認永久刪除。依賴遊戲 repo `20261112_account_deletion.sql`，未套用時頁面會引導聯絡作者。對手已刪帳時顯示「已刪除帳號」，保留本人的戰績。不將本機暱稱、頭像、人物或牌組草稿假裝成已同步。

## 教學完成統計

在遊戲的教學、啟動流程及內部裝置統計安裝後，套用 [教學完成統計 SQL](../deploy/20261230_tutorial_completion.sql)。遊戲回報格式沿用舊版。裝置歷來和每個版本的首次完成可以立即回報，其他更新仍受 10 秒限制。

- 「教學停在哪一步」按裝置與版本核對教學回報和啟動流程。一般教學或啟動頁完整教學任一回報完成即計一次。進主選單、練習獲勝、到達攻擊英雄都不足以證明完成。
- 同版本只有開始或完成訊號的裝置也計入完成率。沒有步驟的裝置另列，不推定停在哪一步。步驟表按最後回報的最遠步驟計算到達數，停留數只含該步尚未確認完成的裝置。
- 近 28 日新裝置及遊客查詢按裝置合併所有版本。歷來最遠步驟的版本可能與完成時不同。啟動頁教學仍要進主選單才計入「主流程」。查詢不改原始回報，沒有收到任何完成訊號就無法補計。

使用隔離的空白測試資料庫跑 [SQL 回歸](../scripts/test-tutorial-completion.sql)，再執行 `node scripts/test-admin-growth.mjs` 和 `node scripts/test-play-analytics-browser.mjs`。

## 對局耗時與版本比較

- 官網更新前，在既有遊戲統計與管理權限 SQL 之後套用 [對局統計 SQL](../deploy/20261230_match_activity.sql)。保留舊查詢，原遊戲回報格式不變。新版 `tcg_admin_match_analytics_v2` 要求管理者登入與有效雙重驗證。
- 在 `/admin#match-duration` 選日期、版本、模式及結束原因後按「查詢」。預設今天，可選昨天、近 7 天（含今天）、全部日期，均以台北時間計。版本選單保留官網版本及歷來回報版本，即使篩選後查無對局也能切換。
- 開局和完賽按場次計算。遊客開局取各裝置、版本、模式的累計開局增量，按回報日歸屬。先在同一裝置、模式與版本內對照逐場回報。若離線對局跨版本才上傳，優先保留逐場紀錄的版本，扣除同日或之後尚未配對的累計增量，再篩選期間。兩種回報沒有共用對局編號，個別開局歸屬可能受延遲影響。登入與正式對戰只在結束後計入開局。指定結束原因時只計符合該原因的已結束對局。
- 完賽依逐場紀錄的結束日計算，包括自行回報正常完成和正式擊敗，不含中退、投降或斷線。跨日和延遲回報會讓兩個數字落在不同日期。無法由差額推算流失人數。
- 舊遊客累計只在首次與末次回報同一天、沒有其他版本逐場紀錄時回填，其他情況僅採可確認日期的逐場資料。刪除裝置統計時會連帶刪除新增的每日計數。未收到對局的版本若該日有遊客活動，仍會顯示零場。
- 按期間計算各版本、回合數、耗時及帳號時間。近期列表和時長色帶取最近 100 場有效耗時，彙總統計使用整個篩選範圍。

## Demo 營運快照與刷新登入

- 網站部署前在既有 Supabase 套用 [官網統計 SQL](../deploy/20261216_site_traffic.sql)，依賴遊戲專案的 `20261121_analytics_security.sql`。可重跑。只新增官網計數表和兩個函式，不重設遊戲資料。不需新增環境密鑰。未套用時只有快照顯示未啟用。
- `/admin#analytics` 可切換今天、昨天、近 7 天（含今天），以台北日期計算。選「近 7 天」可展開每日明細。首次收到網站事件前的日期顯示缺值。最近一次回報顯示各管道最後收件時間，不受期間切換影響。24 小時未收到遊客活動只作提醒，沒有持續發送測試資料。
- 展開「製作宣傳連結」選擇來源，例如巴哈貼文用 `/?utm_source=baha`。可辨識的來源為巴哈、Discord、LINE、Facebook、Google、YouTube、itch.io、日本社團、Game Dev 和 Indie Games。先看標記，再看來源網域。分頁用 sessionStorage 暫存來源類別及時間，30 分鐘無活動或切換到不同的已標記來源另計一次造訪。造訪包含一次瀏覽，重新整理只增加瀏覽。資料不與遊戲裝置或帳號配對。
- 在官網統計 SQL 之後套用 [日本社團來源 SQL](../deploy/20261230_jp_group.sql)。日本社團貼文使用 `/?utm_source=jp_group`，到「營運總覽 → Demo 營運快照 → 宣傳來源」看「日本社團」的造訪和下載點擊。此分類只依連結標記，轉貼到其他地方也會計入，無法判斷訪客所在地。
- 接著套用 [Threads 社群來源 SQL](../deploy/20261230_threads_communities.sql)，再部署官網。Game Dev 用 `/?utm_source=game_dev`，Indie Games 用 `/?utm_source=indie_games`。請在各社群貼文直接放入專屬連結。點引用原文的一般網址無法歸入這兩列。舊版後台請整頁重新整理。
- 只有正式官網網域的首頁、指南、消息、製作群、Android 安裝說明會回報，Preview、DNT 和 GPC 停用。ZIP、APK 及 APK 備援直連計入平台點擊，itch.io 備用頁分開列出。下載區跳轉、GitHub 版本頁不計。匿名事件可能受阻擋或重複，不能推出實際人數、下載完成率或個別玩家來源。
- `tcg_report_site_event` 僅允許匿名增加固定類別計數，每個來源與事件每分鐘最多記 600 次。無逐筆紀錄。讀取統計的 `tcg_admin_site_traffic` 要求現有管理者權限及有效雙重驗證工作階段。
- 通過密碼與雙重驗證後，localStorage 的 `twilight-admin-session` 保存重新整理用的憑證、這次登入的隨機代號和續期時間。背景統計只更新 `twilight-admin-activity` 的登入代號和使用時間，避免其他分頁的舊資料蓋過新憑證。登出會移除兩筆紀錄。密碼設定流程不儲存登入。刷新時先確認管理權限，再回到原分頁或待確認操作。暫時斷線可重試，過期或被撤銷須重新登入。共用電腦離開前請登出。
- 多個分頁使用同一次登入。支援 Web Locks 的瀏覽器會依序換證，輪到時才讀最新憑證。查詢成功只更新使用時間。手動登出會清除這次登入的其他分頁，切換帳號後舊頁不能使用新帳號的憑證。更新前已開啟的舊分頁請關閉或重新整理一次。

驗證：

```bash
node scripts/test-site-traffic.mjs
node scripts/test-play-analytics-browser.mjs
node scripts/test-admin-api.mjs
npm run build
```

SQL regression 使用假帳號、單一交易與回滾。正式登入的密碼及設定流程中的驗證碼由管理者直接在頁面輸入，不複製到聊天、原始碼、命令列或操作紀錄。

## 玩家地區（2026-12-30）

在遊戲資料庫套用 `20261214_internal_installs.sql` 後，再執行 [地區統計 SQL](../deploy/20261230_player_regions.sql)。可重跑，不改動原有遊戲回報或官網流量統計。

- 在「營運總覽 → 玩家地區」查看目前保留的安裝累計。每個安裝只計一次，排除內部測試。占比以有地區回報的安裝為分母。無回報時顯示「待回報」，資料庫未啟用和查詢失敗另行提示。
- `tcg_admin_player_regions()` 需有效管理員雙重驗證工作階段，只傳回 `schema_version`、`total_installs` 與各地區的 `region`、`installs`。舊版安裝沒有地區，不能從瀏覽器、宣傳連結或遊戲語言補算。

### 下次遊戲更新的串接方式

1. 只在玩家開啟選用遊玩統計且 `tcg_report_guest_play` 已成功登記當前版本後，以原有匿名回報管道呼叫 `POST /rest/v1/rpc/tcg_report_player_region`。沿用 `p_install`、`p_token` 與 `p_version`，另傳 `p_region`。請勿把新欄位塞入舊的 `p_stats`。
2. 使用系統設定的 ISO 3166-1 兩碼大寫地區代碼，例如 `JP`、`TW`。無有效地區就略過，不傳語言、IP 或座標。系統地區未必等於實際所在國家，也不能用來判斷來自哪篇貼文。
3. 成功收到 `{"accepted":true}` 後，地區未變就不必重送。相同安裝改報新地區會取代舊值，刪除遊客統計時一起清除。回傳 `accepted: false` 代表安裝或版本不符，無效格式回傳 `22023`。回報失敗不應阻塞啟動或影響其他統計。

## 管理帳號密碼登入（2026-10-24）

- `/admin` 預設顯示 Email／密碼，不再先寄登入驗證碼。Email 可由瀏覽器帳號填入，沒有把管理者信箱或授權名單硬編碼到頁面。
- 密碼屬於這個既有 Supabase Auth 帳號，與 Google／Gmail 網站密碼無關。前端走 `/auth/v1/token?grant_type=password`，接著仍要通過 `tcg_admin_session`；只有密碼正確、不在管理者名單的玩家仍被拒絕並清除 session。
- 「首次設定／忘記密碼」使用既有 Email OTP 驗證，不建立新帳號（`create_user:false`）。只有通過資料庫管理權限查驗後才顯示新密碼與確認欄位。
- 新密碼至少 12 個字元、UTF-8 最多 72 bytes；實際強度與是否允許修改仍由 Supabase Auth 決定。寫入 `/auth/v1/user` 前再查管理角色，成功後登出並回到密碼登入。
- 設定驗證在十分鐘內有效；返回登入、登出或認證失效會清除設定資格。取消後晚到的登入／OTP 回覆不能重新啟用 session，也不能覆蓋較新的登入。
- 密碼送出時清空欄位。密碼與 access token 不寫入 localStorage、sessionStorage、URL 或 console。操作收據的 sessionStorage 仍只保存補發／寄信等既有管理意圖。
- 沿用同一個已驗證 Auth 帳號 UUID 與管理角色，不重建帳號、不新增資料庫授權、不使用 service-role。首次設定不需新增 recovery callback 或 redirect allowlist。

本輪本機驗證：`node scripts/test-admin-api.mjs` 38 項通過、改動程式的 ESLint 與 `tsc --noEmit --incremental false` 通過、Next.js 16.4.2 production build 通過。另以成功角色 RPC 回覆與其 await continuation 間的取消／同帳號重新驗證重現舊設定請求，確認舊 epoch 不會發出 PUT，也不會清掉新設定資格。正式部署、真實管理者密碼登入與密碼變更由主代理和管理者另外驗收；測試僅使用模擬 HTTP 與假憑證。

Next production build 可執行 `node node_modules/next/dist/bin/next build`；本輪沒有執行另一項 Android 下載工作的 `prebuild`。前端登入頁預覽：`node node_modules/next/dist/bin/next start --port 3024`。

API 依據：[Supabase 密碼登入](https://supabase.com/docs/guides/auth/passwords)、[已登入使用者修改密碼](https://supabase.com/docs/reference/javascript/auth-updateuser)。

## 後台雙重驗證（2026-11-13）

**密碼或 Email 驗證碼通過之後，還要輸入驗證 App 的 6 位數字才進得了後台；只有密碼什麼都打不開。** 第一次登入會顯示 QR 碼，用 Google Authenticator、Microsoft Authenticator 或 1Password 等 App 掃描，之後每次登入輸入 App 上「紙鴉牌後台」目前的數字。

- 流程：密碼／Email 驗證碼 → `tcg_admin_session` 確認是管理者 → 查詢、或第一次建立驗證 App（TOTP）→ challenge → verify 取得 aal2 session → 再查一次 `tcg_admin_session`。資料庫回非管理者時直接停下，不會替一般玩家建立第二因素。
- 驗證碼通過前，`rpc()` 不送出任何管理 RPC。驗證碼輸錯可以直接再輸入下一組，不必重打密碼；其他錯誤會登出。
- 沒完成的舊註冊（未驗證的 factor）會先刪掉再發新的 QR 碼。QR 碼只以 `<img>` data URI 顯示（`encodeURIComponent`），不把伺服器回的 SVG 當 HTML 插入。
- 「首次設定／忘記密碼」也一樣：Email 驗證碼之後先過驗證 App，才能設定新密碼。
- 資料庫端由 game repo 的 `deploy/account/20261113_admin_mfa.sql` 強制：每個後台 RPC 都要求 aal2。**順序：先部署這版網站、管理者登入並綁定驗證 App，最後才套用那份 SQL。** 先套 SQL 的話，舊網站會進不了後台。
- 手機遺失：專案擁有者在 Supabase Dashboard → Authentication → Users 刪除該帳號的 MFA factor（或在 SQL Editor 執行 `delete from auth.mfa_factors where user_id = '<帳號 UUID>'`），下次登入重新綁定。
- 前提：Supabase 專案要開啟 TOTP（Dashboard → Authentication → Multi-Factor）。沒開時登入會直接說明要去哪裡開，並清除 session。

本機驗證：`node scripts/test-admin-api.mjs` 53 項通過（新增：只有密碼打不開 RPC、錯碼可重試、第一次綁定與 QR 只當圖片、非管理者不會被建立第二因素、TOTP 未開啟的提示）；`test-play-analytics-browser.mjs` 以正式 build 與合成後端走完含驗證碼的登入。正式環境實際掃碼綁定為 **NOT RUN**（密碼由管理者本人輸入，不交給代理）。

API 依據：[Supabase MFA（TOTP）](https://supabase.com/docs/guides/auth/auth-mfa/totp)。

## 玩家禮物信箱（2026-10-15）

- 在玩家資料的管理操作選「寄送禮物信件」，填標題、內容、卡包券數量及原因，再確認送出。
- 寄出不直接增加包券；玩家在新版遊戲信箱領取後才原子入帳。遊客只顯示既有新手禮物。
- 「禮物信件」頁可分頁查看寄送、待領／已領、發送者、原因及領取前後餘額。
- 發送權限沿用 operator；viewer 可查閱。一次最多 100 包券，不允許未登入／匿名 Auth 使用者。
- 依賴遊戲 repo `deploy/account/20261015_player_mail.sql`。發送意圖沿用原有 sessionStorage UUID 重試；認證失效不抹除尚未確認的操作。

2026-10-14 歷史版本：一般登入曾只接受 6–10 位數字 Email OTP；2026-10-24 起只在首次設定／忘記密碼流程使用。官網 Google 安全標記、套件修補及複審狀態見 [安全檢查紀錄](security-20261014/README.md)。
# 遊玩統計（2026-10-13）

- `/admin` 登入後提供累計試玩指標、近 28 日趨勢、近 24 小時主機連線曲線、每位正式玩家勝敗率與分頁遊客資料。
- 依賴 `20261013_play_analytics.sql`；各讀取 RPC 仍檢查既有管理者名單。不增加管理者或暴露 service key。
- 遊客是匿名裝置回報，沒有姓名／Email／收藏／牌組；清除存檔可能重計，離線直到連網才收到。正式戰績只讀 server match_results。
- 主機 45 秒、遊客活動 90 秒期限。缺失／過期主機心跳顯示待確認；圖線缺少分鐘時中斷，不補成零。兩類在線指標可能重疊，不相加。
- 新主機 publisher 才能產生在線曲線；新客戶端才有遊客回報。舊版歷史不回填。
- `node scripts/test-play-analytics.mjs` 驗證 7 項：新鮮零值、過期、缺值、缺口與 SVG／數據表；`node scripts/test-admin-api.mjs` 涵蓋並行 token refresh。

## 營運控制台視覺改版（2026-10-24）

改版採用深色總覽卡、趨勢火花圖、心跳狀態、近期時長色帶、勝負條、卡牌磁貼與分幣別收支圖；詳細表格及原管理操作仍可查閱。沒有依範例捏造伺服器延遲、連勝、金流或全歷史分布，也不採用「圖像比文字快六萬倍」作為量測結果。

- 總覽卡沿用既有讀取 RPC。火花圖顯示最後回傳日往前七個日曆日，缺值／缺日不補零、不跨缺口連線。週增幅只在連續十四日均有資料時比較；前週為零不算無限成長，含今日的部分日期會明示。
- 主機燈代表收到有效心跳，不代表整台伺服器已通過健康檢查。沿用主機 45 秒、遊客活動 90 秒期限；未知值與零連線分開，沒有 ping 毫秒或推估容量圓環。
- 耗時色帶只統計目前篩選下 `matches` 回傳的近期有效耗時，正式伺服器與自行回報分開。分界為少於 180 秒、180 至未滿 480 秒、480 至 900 秒、超過 900 秒。篩選期間平均／中位數／P90 仍直接讀後端 `groups`，不拿平均值推算分布。至少二十場且長局超過 5% 才顯示觀察提示，不判定作弊或死鎖。
- 勝負條使用勝／（勝＋敗），平手另列，無樣本不顯示假的五成。玩家詳情的連勝只根據近期回傳紀錄；整批都是勝時顯示「至少」，不宣稱查到完整歷史。
- 卡片費用與稀有度固定來自R47 候選來源 `ca27f85db09b77cdad049c5324dbc878642d960a` 的 `data/cards`，共與 `card-names.json` 對應的正式卡牌。`card-catalog.json` 留存來源版本。僅已匯入官網的插畫有縮圖；未知卡保留 ID，費用與品質不猜測。曲線按張數計算，分為 0–7 與 8+ 費；未知卡不進入加權平均。
- 收支取最近至多五十筆交易的當前篩選結果，金幣與鑽石分開，排除失敗並依交易 UUID 去重。缺少前／後餘額不補零，不把本批淨變動說成完整經濟或通膨判定。查詢不寫入任何資產。

驗證入口：`node scripts/test-admin-dashboard.mjs`、既有 `test-admin-api`、`test-play-analytics`、`test-match-duration`、`test-player-commerce`、`npm run lint`、`npm run build`。視覺驗收用 `node scripts/prepare-admin-ui-preview.mjs` 產生忽略目錄內的獨立副本，再依輸出命令啟動本機預覽；不複製環境檔，僅使用假帳號與合成 RPC，寫入一律拒絕。`build/` 同時被 Git、ESLint 和 TypeScript 排除，避免把驗收副本當作正式應用程式輸入。合成預覽不是正式登入驗收；瀏覽器中既有擴充套件注入的 `cz-shortcut-listen` 造成一次 hydration 警告，未以隱藏警告或停用擴充套件處理。

目前驗收紀錄在 `build/admin-ui-20261024/`：桌面與窄螢幕截圖、資料邊界與認證回歸、建置日誌、部署後公開頁驗證。正式管理者登入後的真實資料與人工管理操作另行驗收，不以合成帳號或公開登入頁代替。

## 成長統計與少字改版（2026-11-12）

需要遊戲 repo 的 `deploy/account/20261112_growth_analytics.sql`（`tcg_admin_growth`、`tcg_admin_guest_search`）。資料庫尚未套用時，新區塊顯示「尚未啟用」，其他頁照常運作。

- 營運總覽：原本五格里程碑數字改成兩條漏斗。帳號：註冊 → 建立收藏 → 進正式對戰 → 完成正式對戰（累計）。遊客：近 28 日新裝置的獨立遊玩里程碑（曾開局、曾完賽、開局至少兩次），不宣稱首次開局就完成。教學另外以有回報裝置為分母，缺少回報顯示未知；最遠教學步驟不當作離開步驟。另加正式對戰結束方式色帶與金幣流向（依收據動作分收入／支出，排除失敗收據與管理者）。
- 遊客分析：頁首試玩者搜尋、四格數字（裝置、有開局、總遊玩小時、現在線上）、遊玩里程碑、首日群組留存（隔天、7 天內、第 7 天；窗口未滿顯示斜線、不算 0，旁邊附分母）、教學最遠步驟（依遊戲版本分組）、平台與版本分布。可用 `Traveler-` 後 8 碼找某位試玩者，結果附教學進度。裝置清單改用每個模式一條小色條。
- 卡牌統計：組入率 × 打出率散佈圖（點越大越多牌組帶；有提醒的卡為金色，「常帶卻打不出」在右下）。表格比率格內加長度條，卡名前加費用寶石與稀有度色條，有插畫的卡顯示縮圖。
- 對局耗時：正式對戰每場回合數（雙方回合合計；長條到九成場次，白線為中位數）。
- 教學進度只來自新版遊戲（回報開始／完成次數與最遠步驟）；留存以收到回報的日期計算，離線遊玩要連網後才算進那一天。

驗證：`node scripts/test-admin-growth.mjs`（25 項）、`test-admin-dashboard`、`test-match-duration`、`test-card-stats`、`test-admin-api`、`eslint`、`tsc --noEmit`、`next build --webpack`。合成預覽：`node scripts/prepare-admin-ui-preview.mjs <新的空資料夾>`，已補新 RPC 與卡牌統計的假資料，以及 `onSessionExpired`（舊預覽少了這個方法，頁面會直接當掉）。


## Demo 鑽石申請（2026-11-12，本機完成、未部署）

需遊戲 repo 的 `deploy/account/20261112_demo_diamonds.sql`。全站頁首顯示待處理數；獨立申請列表區分「待建立錢包」「可發放」「已發放」「已結束」。點玩家檔案直接開啟 Demo 申請分頁，並顯示目前鑽石餘額；人工填數量與原因，先預覽再確認，成功後更新餘額。

- 遊客可以申請，註冊／登入接上申請後才可發放；每位帳號／遊客限一筆 Demo 申請。由 operator 決定數量，不自動給幣。申請與帳號關聯不等於同意關聯遊玩紀錄；後者是遊戲裡的獨立選填選項，取得同意後可在玩家商店資產頁展開查看。
- 發放／結案／功能開關共用可重試 UUID，瀏覽器 sessionStorage 只存操作內容，不存 JWT。已送出結果未明時不能重新填另一筆，重新登入仍恢復原操作。
- 後台關閉 Demo 同時限制伺服器申請／發放，新遊戲隱藏入口；歷史與已發餘額不刪除。通知採後台待辦，沒有 Email 寄送。
- 新驗證：`node scripts/test-demo-requests.mjs`。本機合成預覽保留明確標示，所有寫入仍拒絕；不能以預覽結果代表正式資料庫已部署。

## 內部裝置標記（2026-12-14，本機完成、未部署）

「遊客統計」頁的「找某位試玩者」查到裝置後，每列多一顆「這是我的測試機」。按下會先跳確認，確認後呼叫 `tcg_admin_mark_internal_install`：這台已上傳的遊玩統計被刪除、之後也不再記錄。同一區塊下方列出目前的內部裝置，各有「取消」。取消後這台會恢復回報：後台已刪的明細不會復原，但裝置上保存的累計次數會重新上傳，數字不一定從零開始。

- 需要遊戲 repo 的 `deploy/account/20261214_internal_installs.sql` 已套用；沒套用時顯示「內部裝置功能尚未啟用」，查詢功能照常。
- 標記與取消要 operator 權限；viewer 只看得到名單。
- 標記只認裝置代號。在遊戲裡重建遊客會換新代號，新代號立刻照常回報，要再標一次。要一直不計入，請在那台的遊戲設定關閉「遊玩統計」，這個設定不隨重建改變。
- 驗證：`node scripts/test-admin-growth.mjs`（33 項）、`npx tsc --noEmit`、`npx eslint src/app/admin`。瀏覽器實際操作與正式資料庫：NOT RUN。

## 分版本教學與抽卡紀錄（2026-12-15，本機完成、未部署）

先套用遊戲 repo 的兩份 SQL，再部署網站：`deploy/account/20261215_starter_receipt_pool.sql`、`deploy/account/20261215_tutorial_versions.sql`。

- 「教學停在哪一步」改用 `tcg_admin_tutorial_versions`，只計同一個版本內的最遠步驟；同一台裝置在每個版本各算一次，不同版本不能相加。舊版遊戲沒有這份回報，歷史資料不補猜。
- SQL 未套用或該版本沒有回報時，改列「各裝置歷來最遠步驟」，不顯示停留人數與比例：玩過舊版的裝置可能留在舊版，不能用來比較版本流失。
- 玩家的抽卡紀錄分成來源（新手贈包／卡包券）、卡池、數量三欄。整包顯示「2 包（10 張）」，早期零散贈卡只顯示張數。第一份 SQL 未套用時，開在主題池的贈包會顯示成「新手全卡池」，所以順序不能顛倒。
- 玩家清單與明細的新手額度標明單位，例如「30 包（150 張）」。
