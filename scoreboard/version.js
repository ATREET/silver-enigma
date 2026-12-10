/* 計分板版本。新版本加在 history 最上面，current 會跟著第一筆。 */
(function (root) {
  var SCOREBOARD_RELEASES = [
    {
      version: '1.9',
      date: '2026-12-11',
      notes: [
        '有新版時會自動更新，不用再手動清除'
      ]
    },
    {
      version: '1.8',
      date: '2026-12-02',
      notes: [
        '手機上溫度計改到分數下方，橫向由灰排到金',
        '特權名稱和刪除按鈕維持同一列'
      ]
    },
    {
      version: '1.7',
      date: '2026-12-02',
      notes: [
        '加減分項目庫依加分、減分和分類折疊',
        '手機上分數和溫度計不再重疊',
        '修改家長 PIN 要先驗證舊 PIN，不對時可改用初始密碼'
      ]
    },
    {
      version: '1.6',
      date: '2026-12-01',
      notes: [
        '主畫面改為今日紀錄，固定高度可捲動',
        '紀錄可以勾選多筆或整天一起刪除',
        '加減分可以寫備註，確認後留在原頁並顯示今天次數'
      ]
    },
    {
      version: '1.5',
      date: '2026-12-01',
      notes: [
        '使用時每 1 分鐘自動同步，切回 App 或重新連線時也會同步'
      ]
    },
    {
      version: '1.4',
      date: '2026-12-01',
      notes: [
        '版本紀錄預設只顯示最新一版，可展開舊版本',
        '家長 PIN 改成畫面上的數字鍵盤',
        '溫度計旁邊有分數箭頭，會跟著分數升降'
      ]
    },
    {
      version: '1.3',
      date: '2026-12-01',
      notes: [
        '金色煙火、粉紅愛心',
        '星星收集罐與流星動畫',
        '最近紀錄可以左滑刪除',
        '設定裡的版本紀錄'
      ]
    },
    {
      version: '1.2',
      date: '2026-12-01',
      notes: [
        '區間顏色更飽和',
        '金色改成金屬光澤',
        '主畫面改成直立溫度計'
      ]
    },
    {
      version: '1.1',
      date: '2026-12-01',
      notes: [
        '同步按鈕會顯示成功或失敗原因',
        '主畫面日期、週曆與月曆',
        '總覽新增最少出現的好習慣 Top 5',
        '項目庫可以調整分數，刪除前會再確認'
      ]
    },
    {
      version: '1.0',
      date: '2026-12-01',
      notes: [
        '第一版：計分、區間、星星、總覽、同步、iPad 排版（PR #7）'
      ]
    }
  ];
  var api = { current: SCOREBOARD_RELEASES[0].version, history: SCOREBOARD_RELEASES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ScoreVersion = api;
})(typeof self !== 'undefined' ? self : this);
