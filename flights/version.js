/* 航班查詢版本。新版本加在 history 最上面，current 會跟著第一筆。 */
(function (root) {
  'use strict';
  var RELEASES = [
    {
      version: '1.5',
      date: '2026-12-10',
      notes: [
        '只有一種班期的航班直接列出，不再多折一層',
        '班期沒蓋滿所選日期才標出日期',
        '兩種以上班期才可展開，收合時會寫幾種班期'
      ]
    },
    {
      version: '1.4',
      date: '2026-12-10',
      notes: [
        '出發地和目的地各合成一個欄位，點開選單、打字就篩',
        '可以選不限，也可以按清除',
        '目的地清單仍跟著所選區域'
      ]
    },
    {
      version: '1.3',
      date: '2026-12-10',
      notes: [
        '出發地、區域、目的地改成下拉選單，區域會篩選目的地',
        '日期預設今天到一個月後，最長可到 3 個月或班表結束',
        '一打開先選長榮航空，顏色改成較淡的莫蘭迪色'
      ]
    },
    {
      version: '1.2',
      date: '2026-12-10',
      notes: [
        '各航空公司用自己的品牌色標示班號、星期和篩選',
        '同一航班收成一列，點開才看每個日期區間',
        '航線可以收合，結果上方可全部展開或全部收合'
      ]
    },
    {
      version: '1.1',
      date: '2026-12-10',
      notes: [
        '查詢固定為今天起 3 個月',
        '搜尋框收成一行，展開後再改條件',
        '結果依航線分組，並標出每週飛行日'
      ]
    },
    {
      version: '1.0',
      date: '2026-12-10',
      notes: [
        '第一版：查中華、長榮、星宇、台灣虎航、華信、立榮的定期客運班表',
        '可依航空公司、區域、機場、台灣出發地、日期與起飛／抵達時段篩選',
        '班表來自運輸資料流通服務平臺（TDX）定期時刻表'
      ]
    }
  ];
  var api = { current: RELEASES[0].version, history: RELEASES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlightVersion = api;
})(typeof self !== 'undefined' ? self : this);
