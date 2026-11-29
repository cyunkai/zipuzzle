# 國字拼圖 ZiPuzzle

**國字拼圖（ZiPuzzle）** 是一款針對台灣國小學生的「國語易錯生字細節拼圖遊戲」。  
透過**教育部標準楷體向量筆畫**的細粒度拆解，搭配少筆畫、多筆畫、未出頭／未貫穿與形近部件替換等高混淆假部件，幫助孩子在動筆前主動辨識容易寫錯的筆畫細節。

---

## 核心特色

- **嚴格採用教育部標準楷體筆畫**：所有字形向量均從本地 [`g0v/zh-stroke-data`](https://github.com/g0v/zh-stroke-data) 解析，忠實呈現台灣國小標準字形，不使用簡體或日文字庫。
- **無預先分區・自由組字畫布**：
  - 支援滑鼠拖曳、平板觸控拖曳與點擊放置。
  - 答題區不預先分區，學生可自由擺放與微調部件位置；檢查答案時採寬鬆空間判定，全對後平滑歸位為標準楷體。
  - 提供「自由組字」與「結構提示（僅顯示部件位置虛線框，不洩漏筆畫答案）」切換。
- **答錯紅光疊加比對動畫**：放入假部件時，錯誤部件轉為半透明並疊加正確筆畫，將差異筆畫以硃砂紅光閃爍 2 秒並顯示教學提示語，同時自動將錯題排入複習佇列。
- **課次分組與 20+ 字題目總覽**：支援依課本課次分組測驗，內建精簡進度列與可展開題目總覽方格；答對前僅顯示題號，答對後才翻牌顯示國字。
- **出題與題庫管理後台（`/admin`）**：
  - 簡易 PIN 碼保護，出題與遊玩端完全分離（Gemini API Key 僅存於後端環境變數）。
  - 支援 **Gemini Structured Outputs 一鍵自動拆字出題**、**手動筆畫分組**與**批次匯入整課生字**。
  - 內建視覺化假部件編輯器：少筆畫（`remove_stroke`）、多筆畫（`duplicate_stroke`）、縮短／位移（`transform_stroke`）、替換或疊加形近部件（`replace_part`，支援從教育部字庫任意借字與複製並排）。

---

## 畫面預覽

### 學生測驗端
| 自由組字與課次測驗 | 答錯紅光差異筆畫比對 |
| :---: | :---: |
| ![自由組字與課次測驗](docs/screenshots/student-area.png) | ![答錯紅光差異筆畫比對](docs/screenshots/incorrect.png) |

**答對自動歸位為教育部標準楷體與優等印章回饋**
![答對自動歸位與印章回饋](docs/screenshots/correct.png)

### 出題管理後台（`/admin`）
| 題庫管理與課次篩選 | 批次匯入整課生字 |
| :---: | :---: |
| ![題庫管理與課次篩選](docs/screenshots/admin-area.png) | ![批次匯入整課生字](docs/screenshots/batch-add.png) |

**視覺化筆畫分組與假部件即時對照編輯**
![視覺化筆畫分組與假部件編輯](docs/screenshots/quiz-edit.png)

---

## 快速開始（Windows Docker Desktop）

本專案採單一容器部署（Express 後端同時提供靜態前端與 `/api` 服務），使用 **Windows Docker Desktop** 即可快速啟動。

### 1. 事前準備
1. 安裝並啟動 [Docker Desktop for Windows](https://www.docker.com/products/docker-desktop/)（確認左下角顯示 Engine Running）。
2. 下載本專案並進入目錄：
   ```powershell
   git clone <your-repo-url>
   cd zipuzzle
   ```
3. 下載本地教育部筆順資料至 `data/zh-stroke-data`（此資料夾不納入 Git，由 Docker 唯讀掛載）：
   ```powershell
   git clone https://github.com/g0v/zh-stroke-data.git data/zh-stroke-data
   ```
4. 建立資料庫掛載目錄：
   ```powershell
   mkdir data/db
   ```

### 2. 設定環境變數（`.env`）
複製 `.env.example` 為 `.env`：
```powershell
copy .env.example .env
```

編輯根目錄的 `.env`：
```env
# 服務監聽埠號（預設 3001）
PORT=3001

# /admin 出題管理後台 PIN 碼（請自行修改）
ADMIN_PIN=1234

# Google Gemini API Key（選填；填入後可於 /admin 使用 AI 一鍵出題）
GEMINI_API_KEY=your_gemini_api_key_here

# Gemini 模型（預設 gemini-2.5-flash，亦可使用 gemini-3.1-flash-lite 等輕量模型）
GEMINI_MODEL=gemini-2.5-flash

# 反向代理子路徑（直接於根路徑使用請留空；若掛載於子路徑可設為 /zipuzzle）
BASE_PATH=
```

> 沒有設定 `GEMINI_API_KEY` 也能正常使用，於 `/admin` 選擇「載入筆畫手動拆解」即可手動出題。

### 3. 啟動容器
在專案根目錄開啟 PowerShell 執行：
```powershell
docker compose up -d --build
```

首次建置約需 1～2 分鐘，完成後即可透過瀏覽器開啟：
- **學生測驗頁**：`http://localhost:3001/`（帶入學生帳號參數：`http://localhost:3001/?user=student1`）
- **出題管理後台**：`http://localhost:3001/admin`

停止或更新容器：
```powershell
# 停止服務
docker compose down

# 修改程式碼或 .env 後重新建置啟動
docker compose up -d --build
```

---

## 使用指南

### 出題管理後台（`/admin`）
1. 輸入 `.env` 設定的 `ADMIN_PIN` 解鎖後台。
2. **單字出題**：輸入一個繁體國字，點擊 **「AI 一鍵出題預覽」** 或 **「載入筆畫手動拆解」**：
   - 點選右側部件後，點擊左側字形筆畫可自由加入或再點一次移除。
   - 在假部件區可即時預覽「正 vs 假」對照，支援少筆畫、多筆畫、縮短／位移，以及從教育部字庫借用形近筆畫（可全部保留僅疊加，或勾選複製第二份並自訂排列位置）。
3. **批次匯入一課生字**：切換至「批次匯入多個生字」分頁，直接貼上整課生字、選擇學生帳號與課次名稱（例如 `第1課`），一鍵建立待編輯清單後再逐一微調。
4. **指派學生與課次**：儲存題目時輸入學生帳號（如 `student1`）與課次標籤，該學生即可透過 `/?user=student1` 進行測驗。

### 學生測驗頁（`/?user=<學生帳號>`）
- 透過上方 **「測驗範圍」** 選單挑選特定課次、全部題目或未精熟錯題。
- 將右側部件拖曳（或點選後點擊）至左側習字格自由組字，完成後按 **「檢查答案」**。
- 答錯的題目會顯示紅光差異筆畫比對與提示語，並自動排入本次複習佇列尾端。

---

## 本機開發（不透過 Docker）

需要 Node.js 22+：
```powershell
# 安裝前後端相依套件
npm install --prefix server
npm install --prefix client

# 終端機 1：啟動後端（預設 Port 3001）
npm run dev --prefix server

# 終端機 2：啟動前端（http://localhost:5173，自動代理 /api 至後端）
npm run dev --prefix client
```

---

## 資料來源與版權說明

- 國字向量筆順資料來源為 [`g0v/zh-stroke-data`](https://github.com/g0v/zh-stroke-data)（整理自中華民國教育部「常用國字標準字體筆順學習網」），僅供非營利教育學習用途，請勿用於商業用途。
