# 小樹屋學習遊戲

給 3–13 歲孩子的免費學習小遊戲。純 HTML + CSS + JavaScript，不需要打包工具。
不需登入、沒有廣告、沒有追蹤程式；學習紀錄只存在這台裝置的瀏覽器（localStorage）。

目前進度：
- **第 1 階段**：主畫面＋單人練習，主題有「數學」和「英文」。
- **第 2 階段**：「一起玩」——同一台裝置分割畫面，2 人比賽。
- **第 3 階段**：「親子時間」——爸爸媽媽自己出題給孩子玩，並在家長專區看學習紀錄。
- **第 4 階段**：開放全部主題（數學、英文、注音國字、自然常識、生活常識、邏輯思考），題庫擴充到約 1,660 題；
  「一起玩」可以 2–4 人，並新增「合作」玩法。
- **第 5 階段**：新增「高年級（11–13 歲）」，國小高年級到國一的程度，六個主題共約 720 題：
  數學（分數、小數、比例、負數、方程式）、英文（單字和文法）、國語（成語、多音字、修辭、關聯詞）、
  自然科學（生物、物理、化學、地球）、社會（地理、歷史、公民）、邏輯思考（數列、推理、排列組合）。
  高年級時有些主題會換名稱（例如「注音國字」→「國語」、「生活常識」→「社會」），寫在 `data/topics.json` 的 `byAge`。

## 反覆練習也不重複，只複習答錯過的題型

- **程式即時出題**（`js/gen.js`）：數學、邏輯思考（找規律）、英文單字，除了題庫之外還會用程式出新題目，
  數字、圖片、單字每次都不一樣，幾乎不會用完。每一題都有題型代號（`gen`），例如 `mul`（九九乘法）、`fracadd`（異分母分數加法）。
  題型清單在 `js/gen.js` 最下面的 `SKILLS`；改完請跑 `node tools/check-gen.mjs`，它會每種題型出 1,500 題，
  檢查答案真的算對、選項不重複、念的句子沒有阿拉伯數字、圖片都存在。
- **答對過的不再出**：這台裝置會記住出過哪些題目（localStorage 的 `seen`，每組最多記 3,000 題）。
  出題時一定先挑沒出過的；題庫都出過了，能程式出題的主題就全部改用新題目，其他主題才會挑「最久以前出過」的。
- **錯題複習**（localStorage 的 `miss`）：第一次沒答對的題目會記下來，隔 3 題以後再出現，題目上面會有「再練一次」的小標籤。
  - 第 1 次複習：出原本那一題。
  - 之後：出**同一種題型的新題目**（程式出題的就換數字；題庫題目就找同一種問法、還沒玩過的題目）。
  - 複習時第一次就答對 2 次，就算學會，不再複習。複習題不會影響難度。
  - 家長專區的學習紀錄有「等著複習」一欄，看得到每個主題還有幾題要複習。
- 一起玩的比賽也會優先出沒出過的題目，並混入程式出的新題目（比賽不記錄錯題）。
- 選項順序、連連看的左右順序每次都會打亂。
- 家長專區「清除學習紀錄」也會一併清掉這些紀錄。

## 親子時間怎麼運作

- 孩子點「親子時間」會看到爸爸媽媽出好的**題目組**，點一組就開始玩（用單人練習的畫面，每題都會出到、順序打亂，一輪最多 10 題）。
- 畫面下方的「家長專區」要先答一題乘法（例如 `14 × 6`），避免孩子誤闖；答對一次後，這次開著網頁就不用再答。
- 家長專區可以：
  - **出題**：每組有名字、帶領的小動物、給幾歲玩（小小班的數字選項會加點點）。每題可以是
    - **選答案**：寫題目（會用瀏覽器語音念出來），可以在旁邊放 1–10 個圖片，2–4 個答案選項，選項可以是數字、中文、英文單字或圖片，按 ✓ 標出正確答案。
    - **數一數**：選一張圖片和數量，孩子把那麼多個拖進籃子。
  - **試玩、編輯、刪除**題目組（刪除要按兩次）。
  - **匯出／匯入**：把所有題目組存成 `.json` 檔，帶到另一台裝置匯入。匯入時每一題都會重新檢查，看不懂的題目會略過。
  - **學習紀錄**：每個主題玩完幾輪、第一次就答對的比例、目前難度、最近一次玩的日期；可以清除（題目不會刪掉）。
- 「一起玩」選主題時，爸爸媽媽出的題目組也會出現，兩人答同一組題目比賽。
- 自訂題目沒有事先產生的音檔，會用瀏覽器語音念。

## 多人比賽怎麼運作

- 2–4 人。3、4 人時畫面切成上下兩排，面對面坐時上排倒過來（兩邊各坐 1–2 人）。
- **比賽**：同時出題，先答對的人得分（下面的說明）。
- **合作**：每個人答自己的題目，答對了會顯示「等等好朋友」，大家都答對才換下一題；
  第一次就答對會幫大家拿一顆星星，答錯兩次會輕輕提示正確答案。最後沒有名次，每個人都有鼓勵稱號。
- 每位玩家選自己的角色（顏色跟著角色）和年齡，**每個人答自己年齡的題目**，同時出題、先答對的人得分。年齡一樣的玩家會拿到同一題。
- 語音：每題自動念**年紀最小那位**的題目（年齡不同時會先說「小熊的題目」）；中間的「再聽一次」重念這段。
  年齡不同時，每人區塊上方還有自己的「聽」按鈕，念自己的題目。
- 坐法：
  - **面對面**（觸控裝置預設）：平板平放在兩人中間，對面那一半會倒過來。橫放時左右分，直放（手機）時上下分。
  - **坐旁邊**（電腦預設）：不倒過來，玩家 1 按 `1`–`4`、玩家 2 按 `7` `8` `9` `0`、玩家 3 按 `Q` `W` `E` `R`、玩家 4 按 `U` `I` `O` `P` 作答，按鈕上有標示。
- 先答對的人得分；答錯的人這一題暫停 2 秒，暫停完可以再試。共 10 題，前面簡單、後面慢慢變難。
- 比賽不用另外寫題目：單人題庫會自動轉成選擇題（`js/quiz.js`）。
  拖曳數數 → 「數一數，有幾個？」；連連看 → 拿其中一對出題；選項超過 4 個會自動挑 4 個。
- 結束時每人都有名次和一個鼓勵稱號（最快手、最細心、最勇敢、好夥伴），不累積排行榜。

## 資料夾

```
index.html            入口
_headers              Cloudflare Pages 的安全標頭（禁止載入外部程式）
css/style.css         所有樣式（繪本手繪風）
js/app.js             主畫面、選年齡、選主題
js/solo.js            單人練習：一輪 10 題、自動調整難度、答對答錯的回饋
js/multi-setup.js     多人：設定畫面（人數、玩法、角色、年齡、坐法、主題）
js/characters.js      角色清單（小熊、小兔……和各自的顏色）
js/parent.js          親子時間：孩子選題目組、家長關卡、家長專區、出題畫面
js/sets.js            親子時間：題目組的格式檢查、可以用的圖片、轉成主題
js/duel.js            多人：分割畫面比賽、名次與鼓勵
js/quiz.js            把題庫題目轉成比賽用的選擇題
js/gen.js             程式即時出題（數學、找規律、英文單字），檢查：node tools/check-gen.mjs
js/games/count.js     玩法：拖曳數數（把 N 個東西拖進籃子）
js/games/choose.js    玩法：把答案拖進框框（算式、形狀、數數）
js/games/match.js     玩法：配對連連看
js/drag.js            拖曳（滑鼠、觸控、多點觸控都可以）
js/speech.js          念題目（先播 assets/audio 的音檔，沒有才用瀏覽器語音）
data/voice-lines.json 介面會念的固定句子（產生音檔用）
data/voice-fixes.json 多音字更正（BreezyVoice 產生音檔用）
data/voicepacks.json  中文聲音角色（阿克老師……，Azure 預錄）
js/phrases.js         句子 → 音檔名稱（錄音程式和遊戲共用）
tools/make-voices.mjs 用 Azure 錄中文聲音角色（GitHub Actions「錄製中文語音」）
tools/breezyvoice_kaggle.py  在 Kaggle 用 BreezyVoice 產生所有音檔
assets/audio/         產生好的音檔與 manifest.json
js/sound.js           音效（即時合成，不需要音檔）
js/settings.js        靜音設定、難度、學習紀錄（localStorage）
js/ui.js              共用小工具
data/topics.json      模式、年齡、主題的清單
data/<主題>/<年齡>.json  題庫，例如 data/math/3-5.json
assets/img/*.svg      原創插圖
```

## 在自己電腦上試玩

因為題庫用 `fetch()` 讀取，直接雙擊 `index.html` 會讀不到題目，要用一個簡單的網頁伺服器：

```
python -m http.server 8000
```

然後打開 <http://localhost:8000>。（沒有 Python 的話，VS Code 的 Live Server 擴充功能也可以。）

## 上架到 Cloudflare Pages

1. 把這個資料夾推到 GitHub 的一個 repo。
2. Cloudflare 後台 → Workers & Pages → Create → Pages → 連結 GitHub repo。
3. Production branch：`main`；**Build command 留空**；**Build output directory 填 `/`**。
4. 之後每次推送到 `main`，網站就會自動更新。

## 怎麼新增題目

打開對應的 JSON 檔（例如 `data/math/6-8.json`），在 `questions` 陣列裡加一筆。存檔、推上 GitHub 就好。

每一題共同的欄位：

| 欄位 | 說明 |
|---|---|
| `level` | 難度 1、2、3。孩子連續答對 3 題會往上一級，連續答錯 2 題會往下一級 |
| `type` | 玩法：`count`、`choose`、`match` |
| `prompt` | 畫面上顯示的題目文字 |
| `say` | 要念出來的句子（省略就念 `prompt`）。中英混合可寫成 `[["zh","找一找"],["en","cat"]]` |

### 「項目」的寫法（選項、配對都用這個）

| 寫法 | 畫面 |
|---|---|
| `{ "img": "apple" }` | `assets/img/apple.svg` 的圖片 |
| `{ "num": 5 }` | 數字（小小班會在下面加上點點，幫忙數） |
| `{ "text": "cat", "lang": "en" }` | 文字（`lang: "en"` 會用英文字體） |
| `{ "letter": "A" }` | 大字母 |
| `{ "color": "#e8705f" }` | 一塊顏色 |

在項目加上 `"say": "cat"`，連連看時點到就會念出來（預設念英文；加 `"sayLang": "zh"` 改念中文）。

### `count`：拖曳數數

```json
{ "level": 1, "type": "count", "item": "apple", "count": 3,
  "prompt": "把 3 顆蘋果放進籃子", "say": "請把三顆蘋果，放進籃子裡" }
```
- `start`（可省略）：籃子裡一開始就有幾個，例如「籃子裡有 2 顆，放到 5 顆」。
- `extra`（可省略）：旁邊多放幾個，預設小小班 2 個、其他 3 個。

### `choose`：把答案拖進框框

```json
{ "level": 1, "type": "choose",
  "visual": { "img": "apple", "groups": [3, 2], "op": "+" },
  "equation": "3 + 2 = ?",
  "options": [{ "num": 4 }, { "num": 5 }, { "num": 6 }],
  "answer": 1,
  "prompt": "3 + 2 = ?", "say": "三加二，等於多少？" }
```
- `answer` 是正確答案在 `options` 裡的位置，**從 0 開始數**（上例的 5 是第 1 個）。選項在畫面上會自動打亂順序。
- `visual`（可省略）：用圖片表示算式。減法寫成 `{ "img": "fish", "groups": [5], "remove": 2 }`，最後 2 條會變淡。
- `equation`（可省略）：`?` 的位置會變成放答案的框。
- `row`（可省略）：一排東西，例如找規律 `[{ "img": "cat" }, { "img": "chick" }, { "img": "cat" }, { "blank": true }]`，
  `blank` 的位置會變成放答案的框。沒有 `blank` 時只是排一排給孩子看（例如「從左邊數第 3 個是誰？」）。
- 選項數量建議：小小班 2–3 個、低年級 3–4 個、中年級 4–5 個。

### `match`：配對連連看

```json
{ "level": 2, "type": "match", "prompt": "圖片和英文單字連起來",
  "pairs": [
    [{ "img": "cat", "say": "cat" }, { "text": "cat", "lang": "en", "say": "cat" }],
    [{ "img": "dog", "say": "dog" }, { "text": "dog", "lang": "en", "say": "dog" }]
  ] }
```
每一對的第一個放左邊、第二個放右邊，兩邊順序都會打亂。建議：小小班 2–3 對、低年級 3–4 對、中年級 4–5 對。

### 現有的圖片

水果、食物：`apple` `banana` `grape` `orange` `strawberry` `carrot` `egg` `milk` `candy` `icecream`
動物：`cat` `dog` `fish` `chick` `duck` `elephant` `frog` `cow` `bird` `ant` `bee` `butterfly`（還有角色 `bear` `bunny` `turtle` `owl` `hedgehog` `piggy`）
自然：`sun` `moon` `cloud` `rain` `snowflake` `flower` `leaf` `tree` `fire`
生活：`toothbrush` `soap` `umbrella` `traffic-light` `book`
形狀：`circle` `square` `triangle` `rectangle` `oval` `diamond` `star` `heart`

新增圖片：把 SVG 檔放進 `assets/img/`（建議 `viewBox="0 0 100 100"`、線條色 `#5b4a3c`、線寬 4、圓角線頭），題目裡用檔名（不含 `.svg`）即可。

### 新增一個主題

目前六個主題都已經開放。之後要再加新主題：

1. 在 `data/topics.json` 加一筆，`"ready"` 設成 `true`（`false` 會顯示「即將推出」）。
2. 建立 `data/<主題 id>/3-5.json`、`6-8.json`、`9-10.json`、`11-13.json`。
3. （可省略）某個年齡要用不同的名稱或說明，就在主題加上 `"byAge": { "11-13": { "name": "國語", "sub": "成語、字詞、修辭" } }`。

## 語音

**中文聲音角色（和「英文小鎮」同一組）：** 阿克老師（預設）、晨晨老師、小瑜姊姊、雲哲哥哥、安安，
是用 Microsoft Azure 語音服務預先錄好的台灣國語音檔（清單在 `data/voicepacks.json`）。
家長專區 →「中文語音」可以選角色。還沒錄到的句子會先用這台裝置的聲音念。

錄音（第一次、或新增題目之後）：
1. GitHub 這個 repo → Settings → Secrets and variables → Actions → New repository secret，
   新增 `AZURE_SPEECH_KEY` 和 `AZURE_SPEECH_REGION`（和英文小鎮用一樣的值）。
2. Actions →「錄製中文語音」→ Run workflow。`packs` 可以只填 `ke`（先錄阿克老師），空白就是全部。
3. 每個角色約 1,400 句、約 15,000 字（Azure 免費方案每月 50 萬字）。免費方案有速度限制，每個角色約 75 分鐘；
   一次最多跑約 5 個多小時，沒錄完會先存起來，再按一次 Run workflow 就會接著錄。錄好的音檔會自動存進 `assets/audio/packs/`，網站會自動更新。
   已經錄過的句子不會重錄。

**念注音符號：** 題目的 `say` 直接寫注音符號就好，例如連連看的項目 `"say": "ㄅ"`、題目 `"聽一聽，哪一個注音念「ㄅ」？"`。
錄音時會照老師教的念法（ㄅ念ㄅㄛ、ㄉ念ㄉㄜ、ㄓ念ㄓ，平平的第一聲，句子裡的「ㄅ」前後會停一下）；
每個符號的念法和裝置語音用的同音字都在 `js/phrases.js` 的 `ZHUYIN`。想看某句送給 Azure 的內容：`node tools/make-voices.mjs --ssml 'ㄅ'`。

**換成這台裝置的聲音：** 家長專區 →「中文語音」，從這台裝置的國語聲音裡挑一個、調速度，按「試聽」。
選了某個聲音之後，中文就一律用它（不用錄好的音檔）；英文的聲音不會改變。
- 電腦：Edge 瀏覽器內建比較自然的「Microsoft HsiaoChen／HsiaoYu／YunJhe Online (Natural)」台灣國語聲音；Chrome 有「Google 國語（臺灣）」。
- iPhone／iPad：設定 → 輔助使用 → 朗讀內容 → 聲音 → 中文（台灣），下載「美佳（增強版）」等聲音後就會出現在清單裡。
- Android：設定 → 文字轉語音 → 安裝中文（台灣）語音資料。

**預設（自動）：**

1. **優先播放事先產生好的音檔**：`assets/audio/manifest.json` 列出「每句話 → 哪個 .mp3」。
   音檔用 [BreezyVoice](https://huggingface.co/MediaTek-Research/BreezyVoice)（聯發科研究院，Apache-2.0，台灣國語）產生。
2. **找不到音檔就用瀏覽器內建語音**（中文優先找台灣國語 zh-TW）。
   缺音檔的句子會在瀏覽器主控台（F12 → Console）顯示「[語音] 這句沒有音檔」。

### 產生語音音檔（用 Kaggle 免費 GPU，不用在自己電腦裝任何東西）

**聲音：** 預設 `VOICE = "example"`，用 BreezyVoice 附的範本聲音（官方只附這一個），不用自己錄音。
BreezyVoice 是「模仿一段錄音的聲音」，所以**想換成別的中文聲音，就是換一段錄音**：
- 錄一段 `voice.wav`：5–15 秒、一個人清楚地說一段話、沒有背景雜音（網站公開後，任何人都會聽到這個聲音）。
- 一起放進 Dataset，把 `VOICE` 改成 `"mine"`，`VOICE_TEXT` 改成錄音裡說的話（一字不差）。

**步驟：**
1. 到 <https://www.kaggle.com> 註冊並完成手機驗證（才能用 GPU）。
2. Datasets → New Dataset，上傳網站的整個 `data/` 資料夾。
3. Code → New Notebook。右邊 Settings：Accelerator 選 **GPU**、Internet 打開。Add Input 加入剛剛的 Dataset。
4. 把 `tools/breezyvoice_kaggle.py` 整個內容貼進一個 cell，按執行。
   第一次可以先把 `LIMIT = 10` 只做 10 句試聽，滿意了再改回 `0` 全部做。
5. 跑完後到右邊 Output 下載 `audio.zip`，解壓縮到網站的 `assets/audio/`。
6. 打開 `assets/audio/review.html` 一句一句試聽。

**念錯字（多音字）怎麼辦：** 在 `data/voice-fixes.json` 加一行，例如 `"長頸鹿": "長[:ㄔㄤ2]頸鹿"`，句子裡出現這個詞就會照注音念，再重新產生一次。已經先加好「長針、長大、數一數、還剩、種子」等常見多音字。

**新增題目或改了句子：** 重新跑一次步驟 2–5 即可（目前題庫加上介面一共約 1,370 句中文）（Dataset 可以 New Version 更新 data 資料夾）。
程式裡會念的固定句子都列在 `data/voice-lines.json`，改程式的語音時記得一起改。

**英文單字：** 預設交給瀏覽器的英文語音（`ENGLISH = "browser"`）。想試試 BreezyVoice 念英文，改成 `"breezy"`。

**如果安裝失敗：** BreezyVoice 官方有一個 Kaggle 試玩筆記本（<https://www.kaggle.com/code/a24998667/breezyvoice-playground>），
可以按 Copy & Edit 複製它（裡面已經裝好環境），再把 `tools/breezyvoice_kaggle.py` 貼到最後一個 cell 執行。

部分 Android 裝置的瀏覽器語音需要到「設定 → 文字轉語音」下載中文語音（只影響沒有音檔的句子）。

## 隱私

- 不載入任何外部程式、字型或圖片（`_headers` 的 Content-Security-Policy 也禁止）。
- 唯一存下來的資料是 localStorage 裡的 `treehouse.v1`：靜音設定、各主題的難度、練習次數與答對率，以及爸爸媽媽出的題目組。
- 匯出題目只是下載一個檔案到這台裝置，不會上傳到任何地方。
