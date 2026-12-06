# 角色卡遠端即時更新器 (Card Live Sync)

專為「**電腦製卡 → 手機獨立酒館（外網／行動網路）遊玩**」設計的 SillyTavern 第三方擴充插件。

以後在電腦改完角色卡並推上 GitHub，手機上只要點一下「**一鍵更新訂閱角色卡**」，就會自動下載最新 JSON、**覆蓋原角色卡本體與同名世界書**，保留原有頭像與聊天紀錄，也不會產生 `世界書名稱 (1)` 這類重複世界書。

---

## 一、如何安裝此插件到手機 SillyTavern（二選一）

### 方法 A：透過 GitHub 網址一鍵安裝（最推薦，之後也能一鍵更新插件）
1. 在 GitHub 建立一個公開倉庫（例如 `st-card-live-sync`），把本資料夾內的 `manifest.json`、`index.js`、`style.css`、`README.md` 上傳（push）上去。
2. 打開手機 SillyTavern → 上方「**擴充功能（積木圖示）**」→「**安裝擴充功能**」。
3. 貼上你的 GitHub 倉庫網址（例如 `https://github.com/你的帳號/st-card-live-sync`），點安裝並重整酒館即可。

### 方法 B：直接複製資料夾（適合 Termux／本機檔案管理）
把整個 `st-card-live-sync` 資料夾放到手機酒館的：
```text
SillyTavern/public/scripts/extensions/third-party/st-card-live-sync/
```
重新整理手機酒館頁面即可在「擴充功能」選單看到「**角色卡遠端即時更新器 (Card Live Sync)**」。

---

## 二、如何防外流地同步私人角色卡（使用 Private 私人倉庫）

> **強烈建議將放角色卡的 GitHub 倉庫設為 Private（私人）！** 這樣外人完全看不到、搜不到也下載不到你的角色卡。

1. **電腦端把角色卡推上 Private 私人倉庫**：
   - 在 GitHub 建立一個 **Private（私人）** 倉庫，將角色卡檔案（例如 `cards/my-card/my-card_v2.json`）推送上去。
   - 在 GitHub 網頁點開該 `.json` 檔，複製瀏覽器網址列（例如 `https://github.com/你的帳號/你的私人倉庫/blob/main/cards/my-card/my-card_v2.json`）。
2. **申請一把最小權限的唯讀 Token（只給這一個私人倉庫用）**：
   - 前往 GitHub `Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token`。
   - **Repository access**：選 `Only select repositories` → 只勾選你放角色卡的私人倉庫。
   - **Permissions → Repository permissions → Contents**：設為 **`Read-only`**（其他全部保持 No access）。
   - 產生並複製這串 Token（`github_pat_...`）。
3. **手機端填寫一次即可**：
   - 打開手機酒館 → 擴充功能 → 展開「**角色卡遠端即時更新器 (Card Live Sync)**」。
   - 在「**GitHub 私人倉庫唯讀 Token**」密碼框貼上 Token（僅存於你手機本機的酒館設定檔，絕不傳送至任何第三方中轉站，也不會出現在日誌中）。
   - 貼上私人倉庫的 `.json` 網址，點「**＋ 新增訂閱**」，再點「**↻ 立即覆蓋更新**」即可安全拉取！

---

## 三、日後的日常更新流程（只要兩步）

1. **電腦改完卡後**：
   ```bash
   node build.mjs
   git add dist/
   git commit -m "update card"
   git push
   ```
2. **手機打開酒館**：
   - 點聊天輸入框左邊的「**魔棒選單**」→ 點「**一鍵更新訂閱角色卡**」（或到擴充功能裡點「立即覆蓋更新」）。
   - 看到右上角提示「已覆蓋更新；世界書已覆蓋」後，若本次有修改懸浮球／開局頁／Zod 腳本，點一下重新整理頁面即可生效！

---

## 注意事項
- **防外流最佳實踐**：請把角色卡放在 **Private 私人倉庫**並填入最小權限的 `Contents: Read-only` Token；插件本體不含任何卡片內容，可直接手動複製資料夾到手機安裝，完全不必公開任何東西。
- 使用私人倉庫 Token 時，插件會直連 GitHub 官方 REST API（`api.github.com`）拉取原始檔，既安全又沒有 CDN 快取延遲。
- 若角色卡改動了開局頁或酒館助手腳本，更新完後**重新整理頁面**會確保酒館助手載入最新腳本；原有聊天紀錄不會遺失。
