# 全球醫療與照護展覽資訊網

以繁體中文呈現國內外輔具、長照、遠距醫療、智慧醫療展覽資訊。網站由 GitHub Pages 發佈，GitHub Actions 每日自動蒐集。

## 功能
- 國內／國外、國家、年份、四大類別與關鍵字篩選
- 展覽日期、城市、場館、官方網站與資料來源
- 國外展覽名稱嘗試自動翻譯繁體中文
- 月曆與當月展覽清單
- 以名稱、日期、城市去除重複資料
- 每日自動蒐集，也可在 Actions 手動執行

## 自動蒐集方式與限制
scripts/collector.py 使用 Google News RSS 作為展覽發現線索，再嘗試讀取文章頁面抽取展期及官方連結。只有擷取到明確展覽日期範圍的項目才會新增；新聞發布日期不會當成展覽日期。無法確認的城市、場館、官方網址會顯示「待確認」，不會自行編造。

RSS 搜尋不是全球展覽的完整官方資料庫。部分網站可能阻擋自動讀取，故每日結果可能不完整。verified 只代表找到疑似官方網站連結，不代表已人工查證。請以主辦單位官方公告為準。

## 本機執行
    python -m pip install -r requirements.txt
    python scripts/collector.py

## 啟用 GitHub Pages
1. Repository → Settings → Pages。
2. Build and deployment 的 Source 選擇 GitHub Actions。
3. 到 Actions 允許工作流程執行，可手動執行 Daily Exhibition Data Update。
4. 推送網站檔案後，Deploy exhibition directory to GitHub Pages 會自動部署。

網站網址格式：https://provewan-coder.github.io/ZZ/

## 每日更新
每日台灣時間 09:20 執行（cron 使用 UTC）。公開 Repository 若連續 60 天沒有活動，GitHub 可能自動停用排程，可到 Actions 重新啟用。

## 資料欄位
每筆資料包含 title、title_zh、country、region、year、category、category_label、start_date、end_date、city、venue、official_url、source_url、source_name、verified。

網站是公開資訊目錄，不收集訪客個人資料。請遵守資料來源網站使用條款。
