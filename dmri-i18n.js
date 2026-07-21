/* ===== DMRI Rooftop Operation — i18n =====
   Auto-translates the whole simulator (HUD, briefing, prompts, feed,
   tools, ranks) to match the language chosen on the product page.

   Language resolution order:
     1. ?lang= URL parameter (set by the product-page launch links)
     2. localStorage 'ts_lang' (written by the product page)
     3. 'en'
   Supported: en, zh (繁體中文), ja, vi, ms.  Placeholders: {n} {N} {r} {c} {tool} */
(function () {
  var SUP = ['en', 'zh', 'ja', 'vi', 'ms'];
  function resolve() {
    var q = null;
    try { q = new URLSearchParams(location.search).get('lang'); } catch (e) {}
    if (q && SUP.indexOf(q) >= 0) return q;
    var ls = null;
    try { ls = localStorage.getItem('ts_lang'); } catch (e) {}
    if (ls && SUP.indexOf(ls) >= 0) return ls;
    return 'en';
  }
  var lang = resolve();

  // S[key] = { en, zh, ja, vi, ms }
  var S = {
    // ---- chrome / HUD ----
    'ui.exit':        { en: 'Touchstone / Exit to product page', zh: 'Touchstone / 返回產品頁', ja: 'Touchstone / 製品ページへ戻る', vi: 'Touchstone / Thoát về trang sản phẩm', ms: 'Touchstone / Keluar ke laman produk' },
    'ui.back':        { en: '← Back to UT-230 product page', zh: '← 返回 UT-230 產品頁', ja: '← UT-230 製品ページへ戻る', vi: '← Quay lại trang sản phẩm UT-230', ms: '← Kembali ke laman produk UT-230' },
    'ui.moisture':    { en: 'Moisture', zh: '含水率', ja: '含水率', vi: 'Độ ẩm', ms: 'Kelembapan' },
    'ui.injPressure': { en: 'Injection pressure', zh: '注入壓力', ja: '注入圧力', vi: 'Áp lực bơm', ms: 'Tekanan suntikan' },
    'ui.cartridge':   { en: '× UT-230 cartridge', zh: '× UT-230 膠管', ja: '× UT-230 カートリッジ', vi: '× hộp keo UT-230', ms: '× kartrij UT-230' },
    'ui.packerSupply':{ en: '× injection packer', zh: '× 注入止水針', ja: '× 注入パッカー', vi: '× packer bơm keo', ms: '× packer suntikan' },
    'ui.resinMix':    { en: '2K PU resin / mix 1:1', zh: '雙液型 PU 樹脂 / 1:1 調配', ja: '2液型PU樹脂 / 1:1混合', vi: 'Keo PU 2 thành phần / trộn 1:1', ms: 'Resin PU 2K / campur 1:1' },
    'ui.act':         { en: 'Act', zh: '操作', ja: '操作', vi: 'Thao tác', ms: 'Tindak' },
    'ui.score':       { en: 'SCORE', zh: '分數', ja: 'スコア', vi: 'ĐIỂM', ms: 'SKOR' },

    // ---- briefing ----
    'brief.eyebrow':  { en: 'Operation briefing — Top floor, Block C', zh: '作業簡報 — C 棟頂樓', ja: '作業ブリーフィング — C棟 最上階', vi: 'Tóm tắt thi công — Tầng trên cùng, Khối C', ms: 'Taklimat operasi — Tingkat atas, Blok C' },
    'brief.title':    { en: 'Rooftop Operation', zh: '頂樓作業', ja: '屋上オペレーション', vi: 'Thi công trên mái', ms: 'Operasi Bumbung' },
    'brief.sub':      { en: 'You start in the top-floor living room: water is dripping from the ceiling into buckets. Nothing on the roof is broken to the eye — only standing water and a damp patch betray the failed membrane. Log the leak points, take the stairwell up, and execute the full Damaged Membrane Regeneration by Injection procedure with UT-230: nine holes in a checkerboard grid across a Ø3 m zone — without removing a single tile.',
                        zh: '你從頂樓客廳開始：天花板正在滴水，落入水桶。屋頂表面看似完好 — 僅有積水與一處潮濕痕跡透露防水層已失效。記錄漏點，沿樓梯上到屋頂，使用 UT-230 執行完整的「破損防水層注入再生」工法：在 Ø3 公尺範圍內以棋盤格鑽設九孔 — 完全不需拆除任何一片磁磚。',
                        ja: 'スタートは最上階のリビング。天井から水が滴り、バケツに落ちている。屋上は一見どこも壊れていない — 溜まった水と湿ったシミだけが防水層の劣化を物語る。漏水点を記録し、階段で屋上へ上がり、UT-230 で「劣化防水層の注入再生」工法を完遂する：Ø3 m の範囲に市松状に9孔 — タイルを一枚も剥がさずに。',
                        vi: 'Bạn bắt đầu ở phòng khách tầng trên cùng: nước nhỏ từ trần xuống các xô hứng. Nhìn bề mặt mái không có gì hư hỏng — chỉ vũng nước đọng và mảng ẩm tố cáo lớp màng đã hỏng. Ghi nhận các điểm rò, lên cầu thang và thực hiện trọn quy trình Tái tạo màng hư hỏng bằng bơm keo với UT-230: chín lỗ theo lưới bàn cờ trong vùng Ø3 m — không cần gỡ một viên gạch nào.',
                        ms: 'Anda bermula di ruang tamu tingkat atas: air menitis dari siling ke dalam baldi. Pada pandangan mata bumbung tidak rosak — hanya air bertakung dan tompok lembap menandakan membran telah gagal. Log titik bocor, naik tangga, dan laksanakan prosedur penuh Regenerasi Membran Rosak melalui Suntikan dengan UT-230: sembilan lubang dalam grid papan dam merentas zon Ø3 m — tanpa menanggalkan satu jubin pun.' },
    'brief.s1':       { en: 'Observe — log the ceiling leak points in the room', zh: '觀察 — 記錄室內天花板漏點', ja: '観察 — 室内天井の漏水点を記録', vi: 'Quan sát — ghi các điểm rò trên trần', ms: 'Perhati — log titik bocor siling dalam bilik' },
    'brief.s2':       { en: 'Take the stairs to the roof; survey the damp zones', zh: '沿樓梯上屋頂；勘查潮濕區域', ja: '階段で屋上へ；湿潤域を調査', vi: 'Lên cầu thang ra mái; khảo sát vùng ẩm', ms: 'Naik tangga ke bumbung; tinjau zon lembap' },
    'brief.s3':       { en: 'Mark a Ø3 m checkerboard grid of drill points', zh: '在 Ø3 公尺內標出棋盤格鑽孔點', ja: 'Ø3 m に市松状の穿孔点をマーキング', vi: 'Đánh dấu lưới bàn cờ Ø3 m các điểm khoan', ms: 'Tanda grid papan dam Ø3 m titik gerudi' },
    'brief.s4':       { en: 'Drill ∅10 mm holes — plumb, 90° to the floor', zh: '鑽 ∅10 mm 孔 — 垂直、與地面成 90°', ja: '∅10 mm 孔を穿孔 — 床に対し垂直90°', vi: 'Khoan lỗ ∅10 mm — thẳng đứng, 90° với sàn', ms: 'Gerudi lubang ∅10 mm — tegak, 90° ke lantai' },
    'brief.s5':       { en: 'Seat and crank the injection packers tight', zh: '裝入注入止水針並旋緊', ja: '注入パッカーを差込み締付ける', vi: 'Lắp và siết chặt các packer bơm keo', ms: 'Pasang dan ketatkan packer suntikan' },
    'brief.s6':       { en: 'Inject UT-230 until backflow at the next packer', zh: '注入 UT-230 直到鄰孔回流', ja: '隣のパッカーで逆流するまで UT-230 を注入', vi: 'Bơm UT-230 đến khi trào ngược ở packer kế', ms: 'Suntik UT-230 hingga aliran balik di packer sebelah' },
    'brief.s7':       { en: 'Back the packers out and fill holes with mortar', zh: '退出止水針並以砂漿封孔', ja: 'パッカーを抜きモルタルで充填', vi: 'Tháo packer và trám lỗ bằng vữa', ms: 'Tanggalkan packer dan isi lubang dengan mortar' },
    'brief.start':    { en: 'Begin operation', zh: '開始作業', ja: '作業を開始', vi: 'Bắt đầu thi công', ms: 'Mula operasi' },

    // ---- keys legend ----
    'keys.move':      { en: 'move', zh: '移動', ja: '移動', vi: 'di chuyển', ms: 'gerak' },
    'keys.look':      { en: 'free look', zh: '視角', ja: '視点', vi: 'nhìn quanh', ms: 'lihat bebas' },
    'keys.use':       { en: 'use tool', zh: '使用工具', ja: '工具を使用', vi: 'dùng dụng cụ', ms: 'guna alat' },
    'keys.tools':     { en: 'tools', zh: '工具', ja: '工具', vi: 'dụng cụ', ms: 'alat' },
    'keys.run':       { en: 'run', zh: '奔跑', ja: '走る', vi: 'chạy', ms: 'lari' },
    'keys.mute':      { en: 'mute', zh: '靜音', ja: 'ミュート', vi: 'tắt tiếng', ms: 'senyap' },
    'keys.pause':     { en: 'pause', zh: '暫停', ja: '一時停止', vi: 'tạm dừng', ms: 'jeda' },

    // ---- touch legend ----
    'keys.tmove':     { en: 'Left stick — move · full tilt to run', zh: '左搖桿 — 移動，推到底奔跑', ja: '左スティック — 移動・倒し切りで走る', vi: 'Cần trái — di chuyển · đẩy hết để chạy', ms: 'Kayu kiri — gerak · tolak penuh untuk lari' },
    'keys.tlook':     { en: 'Drag screen — look around', zh: '拖拽畫面 — 環視四周', ja: '画面ドラッグ — 視点移動', vi: 'Kéo màn hình — nhìn quanh', ms: 'Seret skrin — lihat sekeliling' },
    'keys.tact':      { en: 'Hold ACT — use tool', zh: '按住「操作」— 使用工具', ja: '「操作」長押し — 工具を使用', vi: 'Giữ nút thao tác — dùng dụng cụ', ms: 'Tahan butang — guna alat' },
    'keys.ttool':     { en: 'Tap toolbar — switch tool', zh: '點選工具列 — 切換工具', ja: 'ツールバーをタップ — 工具切替', vi: 'Chạm thanh dụng cụ — đổi dụng cụ', ms: 'Ketik bar alat — tukar alat' },
    'ui.rotate':      { en: 'Rotate to landscape for a wider view', zh: '建議橫向持機，視野更寬', ja: '横向きにすると視野が広がります', vi: 'Xoay ngang máy để có tầm nhìn rộng hơn', ms: 'Pusing melintang untuk pandangan lebih luas' },

    // ---- pause ----
    'pause.eyebrow':  { en: 'Operation paused', zh: '作業已暫停', ja: '作業を一時停止', vi: 'Đã tạm dừng', ms: 'Operasi dijeda' },
    'pause.title':    { en: 'On standby', zh: '待命中', ja: '待機中', vi: 'Đang chờ', ms: 'Dalam sedia' },
    'pause.sub':      { en: 'The site is waiting. Resume to continue the injection sequence.', zh: '工地待命中。繼續以接續注入流程。', ja: '現場は待機中。再開して注入手順を続行。', vi: 'Công trường đang chờ. Tiếp tục để tiếp tục quy trình bơm keo.', ms: 'Tapak sedang menunggu. Sambung untuk teruskan urutan suntikan.' },
    'pause.resume':   { en: 'Resume', zh: '繼續', ja: '再開', vi: 'Tiếp tục', ms: 'Sambung' },
    'pause.restart':  { en: 'Restart', zh: '重新開始', ja: 'やり直す', vi: 'Bắt đầu lại', ms: 'Mula semula' },

    // ---- complete ----
    'done.eyebrow':   { en: 'Operation report', zh: '作業報告', ja: '作業レポート', vi: 'Báo cáo thi công', ms: 'Laporan operasi' },
    'done.title1':    { en: 'Membrane ', zh: '防水層', ja: '防水層を', vi: 'Màng ', ms: 'Membran ' },
    'done.title2':    { en: 'regenerated', zh: '已再生', ja: '再生完了', vi: 'đã tái tạo', ms: 'dijana semula' },
    'done.sub':       { en: 'Resin has dispersed across the membrane interface and cured into a continuous elastic barrier. Leak sealed — no tiles removed, no occupants displaced.',
                        zh: '樹脂已於防水層界面擴散並固化為連續彈性屏障。漏水封堵 — 未拆除任何磁磚，住戶無需遷離。',
                        ja: '樹脂が防水層界面に拡散し、連続した弾性バリアに硬化した。漏水を封止 — タイル撤去なし、居住者の退去なし。',
                        vi: 'Keo đã lan khắp bề mặt tiếp giáp màng và đóng rắn thành lớp chắn đàn hồi liên tục. Rò rỉ đã bịt — không gỡ gạch, không di dời cư dân.',
                        ms: 'Resin telah merebak merentas antara muka membran dan mengeras menjadi penghadang elastik berterusan. Bocor ditutup — tiada jubin ditanggalkan, tiada penghuni dipindahkan.' },
    'done.time':      { en: 'Time', zh: '時間', ja: 'タイム', vi: 'Thời gian', ms: 'Masa' },
    'done.score':     { en: 'Score', zh: '分數', ja: 'スコア', vi: 'Điểm', ms: 'Skor' },
    'done.best':      { en: 'Best time', zh: '最佳時間', ja: 'ベストタイム', vi: 'Thời gian tốt nhất', ms: 'Masa terbaik' },
    'done.crew':      { en: 'Crew rating: ', zh: '施工評等：', ja: '作業員評価：', vi: 'Xếp hạng đội: ', ms: 'Penarafan kru: ' },
    'done.again':     { en: 'Run it again', zh: '再玩一次', ja: 'もう一度', vi: 'Chơi lại', ms: 'Main semula' },

    // ---- tools ----
    'tool.meter':     { en: 'Moisture meter', zh: '含水率計', ja: '水分計', vi: 'Máy đo độ ẩm', ms: 'Meter kelembapan' },
    'tool.marker':    { en: 'Paint marker', zh: '油漆筆', ja: 'ペイントマーカー', vi: 'Bút dấu sơn', ms: 'Penanda cat' },
    'tool.drill':     { en: 'Hammer drill', zh: '電鎚鑽', ja: 'ハンマードリル', vi: 'Máy khoan búa', ms: 'Gerudi tukul' },
    'tool.packer':    { en: 'Packer + wrench', zh: '止水針 + 扳手', ja: 'パッカー + レンチ', vi: 'Packer + cờ lê', ms: 'Packer + sepana' },
    'tool.gun':       { en: 'Injection gun', zh: '注入槍', ja: '注入ガン', vi: 'Súng bơm keo', ms: 'Pistol suntikan' },
    'tool.trowel':    { en: 'Mortar trowel', zh: '砂漿抹刀', ja: 'モルタル鏝', vi: 'Bay trát vữa', ms: 'Sudip mortar' },

    // ---- phase labels ----
    'ph.observe':     { en: 'Phase 1 / 7 — Observe', zh: '階段 1 / 7 — 觀察', ja: 'フェーズ 1 / 7 — 観察', vi: 'Giai đoạn 1 / 7 — Quan sát', ms: 'Fasa 1 / 7 — Perhati' },
    'ph.survey':      { en: 'Phase 2 / 7 — Survey', zh: '階段 2 / 7 — 勘查', ja: 'フェーズ 2 / 7 — 調査', vi: 'Giai đoạn 2 / 7 — Khảo sát', ms: 'Fasa 2 / 7 — Tinjau' },
    'ph.mark':        { en: 'Phase 3 / 7 — Mark', zh: '階段 3 / 7 — 標記', ja: 'フェーズ 3 / 7 — マーキング', vi: 'Giai đoạn 3 / 7 — Đánh dấu', ms: 'Fasa 3 / 7 — Tanda' },
    'ph.drill':       { en: 'Phase 4 / 7 — Drill', zh: '階段 4 / 7 — 鑽孔', ja: 'フェーズ 4 / 7 — 穿孔', vi: 'Giai đoạn 4 / 7 — Khoan', ms: 'Fasa 4 / 7 — Gerudi' },
    'ph.packers':     { en: 'Phase 5 / 7 — Packers', zh: '階段 5 / 7 — 止水針', ja: 'フェーズ 5 / 7 — パッカー', vi: 'Giai đoạn 5 / 7 — Packer', ms: 'Fasa 5 / 7 — Packer' },
    'ph.inject':      { en: 'Phase 6 / 7 — Inject', zh: '階段 6 / 7 — 注入', ja: 'フェーズ 6 / 7 — 注入', vi: 'Giai đoạn 6 / 7 — Bơm keo', ms: 'Fasa 6 / 7 — Suntik' },
    'ph.remove':      { en: 'Phase 7 / 7 — Remove & fill', zh: '階段 7 / 7 — 退針封孔', ja: 'フェーズ 7 / 7 — 撤去・充填', vi: 'Giai đoạn 7 / 7 — Tháo & trám', ms: 'Fasa 7 / 7 — Tanggal & isi' },

    // ---- phase texts ----
    'txt.observe':    { en: 'Water is coming through the ceiling. Log each active leak point with the moisture meter.', zh: '水正從天花板滲入。以含水率計記錄每個活動漏點。', ja: '天井から水が浸入している。水分計で各漏水点を記録する。', vi: 'Nước đang thấm qua trần. Dùng máy đo độ ẩm ghi từng điểm rò đang hoạt động.', ms: 'Air menembusi siling. Log setiap titik bocor aktif dengan meter kelembapan.' },
    'txt.survey':     { en: 'You are on the roof. Scan the damp zones to project the leak centre onto the surface.', zh: '你已在屋頂。掃描潮濕區域，將漏水中心投影至表面。', ja: '屋上にいる。湿潤域をスキャンし、漏水中心を表面に投影する。', vi: 'Bạn đang trên mái. Quét các vùng ẩm để chiếu tâm rò lên bề mặt.', ms: 'Anda di bumbung. Imbas zon lembap untuk unjurkan pusat bocor ke permukaan.' },
    'txt.mark':       { en: 'Mark {N} drill points in a checkerboard pattern across the Ø3 m zone around the projected leak centre.', zh: '在投影漏水中心周圍 Ø3 公尺範圍內，以棋盤格標出 {N} 個鑽孔點。', ja: '投影した漏水中心の周囲 Ø3 m に市松状で {N} 箇所の穿孔点をマーキングする。', vi: 'Đánh dấu {N} điểm khoan theo kiểu bàn cờ trong vùng Ø3 m quanh tâm rò đã chiếu.', ms: 'Tanda {N} titik gerudi corak papan dam merentas zon Ø3 m sekeliling pusat bocor terunjur.' },
    'txt.drill':      { en: 'Drill a ∅10 mm hole at every mark — hold the drill plumb, 90° to the floor, stopping above the membrane.', zh: '在每個標記鑽 ∅10 mm 孔 — 鑽頭保持垂直、與地面成 90°，止於防水層上方。', ja: '各マークに ∅10 mm 孔を穿孔 — ドリルを床に対し垂直90°に保ち、防水層手前で止める。', vi: 'Khoan lỗ ∅10 mm tại mỗi dấu — giữ máy thẳng đứng, 90° với sàn, dừng trên lớp màng.', ms: 'Gerudi lubang ∅10 mm di setiap tanda — pegang gerudi tegak, 90° ke lantai, berhenti atas membran.' },
    'txt.packers':    { en: 'Insert an injection packer in each hole and crank the wrench until the rubber grips.', zh: '在每孔裝入注入止水針，旋緊扳手直到橡膠咬合。', ja: '各孔に注入パッカーを差込み、ゴムが効くまでレンチで締付ける。', vi: 'Lắp một packer bơm keo vào mỗi lỗ và siết cờ lê đến khi cao su bám chặt.', ms: 'Masukkan packer suntikan ke setiap lubang dan ketatkan sepana sehingga getah mencengkam.' },
    'txt.inject':     { en: 'Couple the gun and inject UT-230 until back-pressure holds and resin backflows at the adjacent packer.', zh: '接上注入槍並注入 UT-230，直到背壓穩定且樹脂於鄰孔回流。', ja: 'ガンを連結し UT-230 を注入。背圧が保たれ、隣のパッカーで樹脂が逆流するまで続ける。', vi: 'Nối súng và bơm UT-230 đến khi áp lực ngược ổn định và keo trào ngược ở packer kế bên.', ms: 'Sambung pistol dan suntik UT-230 hingga tekanan balik kekal dan resin mengalir balik di packer bersebelahan.' },
    'txt.remove':     { en: 'Back each packer out with the wrench, then fill every hole flush with repair mortar. Confirm the slab reads dry.', zh: '以扳手退出每支止水針，再以修補砂漿填平每孔。確認版面讀數為乾。', ja: 'レンチで各パッカーを抜き、補修モルタルで各孔を平らに充填する。スラブが乾燥を示すことを確認。', vi: 'Dùng cờ lê tháo từng packer, rồi trám phẳng mỗi lỗ bằng vữa sửa chữa. Xác nhận sàn đo khô.', ms: 'Tanggalkan setiap packer dengan sepana, kemudian isi setiap lubang rata dengan mortar baik pulih. Sahkan papak menunjukkan kering.' },

    // ---- counts ----
    'cnt.observe':    { en: '{n} / 3 leak points logged', zh: '已記錄 {n} / 3 漏點', ja: '漏水点 {n} / 3 記録', vi: 'đã ghi {n} / 3 điểm rò', ms: '{n} / 3 titik bocor dilog' },
    'cnt.survey':     { en: '{n} / 3 zones scanned', zh: '已掃描 {n} / 3 區', ja: '{n} / 3 域スキャン', vi: 'đã quét {n} / 3 vùng', ms: '{n} / 3 zon diimbas' },
    'cnt.mark':       { en: '{n} / {N} positions marked', zh: '已標記 {n} / {N} 點', ja: '{n} / {N} 箇所マーク', vi: 'đã đánh dấu {n} / {N} vị trí', ms: '{n} / {N} kedudukan ditanda' },
    'cnt.drill':      { en: '{n} / {N} holes drilled', zh: '已鑽 {n} / {N} 孔', ja: '{n} / {N} 孔 穿孔', vi: 'đã khoan {n} / {N} lỗ', ms: '{n} / {N} lubang digerudi' },
    'cnt.packers':    { en: '{n} / {N} packers seated', zh: '已裝 {n} / {N} 止水針', ja: '{n} / {N} パッカー設置', vi: 'đã lắp {n} / {N} packer', ms: '{n} / {N} packer dipasang' },
    'cnt.inject':     { en: '{n} / {N} packers injected', zh: '已注入 {n} / {N} 孔', ja: '{n} / {N} 注入完了', vi: 'đã bơm {n} / {N} packer', ms: '{n} / {N} packer disuntik' },
    'cnt.remove':     { en: '{r} / {N} removed · {c} / {N} filled', zh: '已退 {r} / {N} · 已封 {c} / {N}', ja: '撤去 {r} / {N}・充填 {c} / {N}', vi: 'tháo {r} / {N} · trám {c} / {N}', ms: 'tanggal {r} / {N} · isi {c} / {N}' },
    'cnt.exitRoof':   { en: 'Exit: ROOF ACCESS door at the top of the stairs', zh: '出口：樓梯頂端的「屋頂通道」門', ja: '出口：階段上の「屋上アクセス」扉', vi: 'Lối ra: cửa LÊN MÁI ở đầu cầu thang', ms: 'Keluar: pintu AKSES BUMBUNG di hujung tangga' },

    // ---- objective overrides ----
    'obj.allLogged':  { en: 'All leak points logged. Take the stairwell up to the roof.', zh: '所有漏點已記錄。沿樓梯上到屋頂。', ja: '全漏水点を記録。階段で屋上へ上がる。', vi: 'Đã ghi mọi điểm rò. Lên cầu thang ra mái.', ms: 'Semua titik bocor dilog. Naik tangga ke bumbung.' },

    // ---- feed messages ----
    'fd.audioMuted':  { en: 'Audio muted', zh: '已靜音', ja: '音声ミュート', vi: 'Đã tắt tiếng', ms: 'Audio disenyapkan' },
    'fd.audioOn':     { en: 'Audio on', zh: '已開啟音效', ja: '音声オン', vi: 'Đã bật tiếng', ms: 'Audio dihidupkan' },
    'fd.onRoof':      { en: 'On the roof — locate the damp zone over the leak', zh: '已到屋頂 — 找出漏點上方的潮濕區', ja: '屋上に到達 — 漏水上の湿潤域を特定', vi: 'Đã lên mái — tìm vùng ẩm trên điểm rò', ms: 'Di bumbung — cari zon lembap atas bocor' },
    'fd.leakLogged':  { en: 'Ceiling leak point logged', zh: '已記錄天花板漏點', ja: '天井の漏水点を記録', vi: 'Đã ghi điểm rò trần', ms: 'Titik bocor siling dilog' },
    'fd.leakPattern': { en: 'Leak pattern recorded — take the stairwell to the roof', zh: '漏水分布已記錄 — 沿樓梯上屋頂', ja: '漏水パターンを記録 — 階段で屋上へ', vi: 'Đã ghi mẫu rò — lên cầu thang ra mái', ms: 'Corak bocor direkod — naik tangga ke bumbung' },
    'fd.dampConfirmed':{ en: 'Damp zone confirmed', zh: '潮濕區已確認', ja: '湿潤域を確認', vi: 'Đã xác nhận vùng ẩm', ms: 'Zon lembap disahkan' },
    'fd.leakProjected':{ en: 'Leak centre projected — Ø3 m checkerboard grid plotted', zh: '漏水中心已投影 — Ø3 公尺棋盤格已繪定', ja: '漏水中心を投影 — Ø3 m 市松グリッドを作成', vi: 'Đã chiếu tâm rò — vẽ lưới bàn cờ Ø3 m', ms: 'Pusat bocor diunjur — grid papan dam Ø3 m diplot' },
    'fd.markPoint':   { en: 'Drill point marked', zh: '鑽孔點已標記', ja: '穿孔点をマーク', vi: 'Đã đánh dấu điểm khoan', ms: 'Titik gerudi ditanda' },
    'fd.holeDrilled': { en: 'Hole drilled — no membrane strike', zh: '已鑽孔 — 未傷及防水層', ja: '穿孔完了 — 防水層に未到達', vi: 'Đã khoan lỗ — không chạm màng', ms: 'Lubang digerudi — tidak kena membran' },
    'fd.packerSeated':{ en: 'Packer seated and tightened', zh: '止水針已就位並旋緊', ja: 'パッカーを設置・締付完了', vi: 'Đã lắp và siết packer', ms: 'Packer dipasang dan diketatkan' },
    'fd.backpressure':{ en: 'Back-pressure holds — resin dispersed', zh: '背壓穩定 — 樹脂已擴散', ja: '背圧保持 — 樹脂が拡散', vi: 'Áp lực ngược ổn định — keo đã lan', ms: 'Tekanan balik kekal — resin merebak' },
    'fd.saturated':   { en: 'Membrane interface saturated — leak stopped', zh: '防水層界面已飽和 — 漏水停止', ja: '防水層界面が飽和 — 漏水停止', vi: 'Bề mặt màng bão hòa — hết rò', ms: 'Antara muka membran tepu — bocor berhenti' },
    'fd.packerOut':   { en: 'Packer backed out', zh: '止水針已退出', ja: 'パッカーを抜去', vi: 'Đã tháo packer', ms: 'Packer ditanggalkan' },
    'fd.holeFilled':  { en: 'Hole filled flush with mortar', zh: '孔已以砂漿填平', ja: '孔をモルタルで平らに充填', vi: 'Đã trám lỗ phẳng bằng vữa', ms: 'Lubang diisi rata dengan mortar' },
    'fd.timeBonus':   { en: 'Time bonus', zh: '時間獎勵', ja: 'タイムボーナス', vi: 'Thưởng thời gian', ms: 'Bonus masa' },
    'fd.backflow':    { en: 'Backflow at adjacent packer — port saturated', zh: '鄰孔回流 — 該孔已飽和', ja: '隣のパッカーで逆流 — ポート飽和', vi: 'Trào ngược ở packer kế — cổng bão hòa', ms: 'Aliran balik di packer sebelah — port tepu' },
    'fd.logFirst':    { en: 'Log all three ceiling leak points before heading up', zh: '上樓前請先記錄三處天花板漏點', ja: '上る前に天井の漏水点3箇所を記録', vi: 'Ghi đủ ba điểm rò trần trước khi lên', ms: 'Log ketiga-tiga titik bocor siling sebelum naik' },

    // ---- prompts (LMB kept as <b>) ----
    'pr.1':           { en: 'Hold <b>LMB</b> to log the leak point', zh: '按住 <b>左鍵</b> 記錄漏點', ja: '<b>左クリック</b>長押しで漏水点を記録', vi: 'Giữ <b>chuột trái</b> để ghi điểm rò', ms: 'Tahan <b>klik kiri</b> untuk log titik bocor' },
    'pr.2':           { en: 'Hold <b>LMB</b> to scan moisture', zh: '按住 <b>左鍵</b> 掃描含水率', ja: '<b>左クリック</b>長押しで含水率をスキャン', vi: 'Giữ <b>chuột trái</b> để quét độ ẩm', ms: 'Tahan <b>klik kiri</b> untuk imbas kelembapan' },
    'pr.3':           { en: 'Click <b>LMB</b> to mark drill point', zh: '點擊 <b>左鍵</b> 標記鑽孔點', ja: '<b>左クリック</b>で穿孔点をマーク', vi: 'Nhấp <b>chuột trái</b> để đánh dấu điểm khoan', ms: 'Klik <b>klik kiri</b> untuk tanda titik gerudi' },
    'pr.4':           { en: 'Hold <b>LMB</b> to drill — plumb, 90°', zh: '按住 <b>左鍵</b> 鑽孔 — 垂直 90°', ja: '<b>左クリック</b>長押しで穿孔 — 垂直90°', vi: 'Giữ <b>chuột trái</b> để khoan — thẳng 90°', ms: 'Tahan <b>klik kiri</b> untuk gerudi — tegak 90°' },
    'pr.5':           { en: 'Hold <b>LMB</b> to crank the packer tight', zh: '按住 <b>左鍵</b> 旋緊止水針', ja: '<b>左クリック</b>長押しでパッカーを締付け', vi: 'Giữ <b>chuột trái</b> để siết packer', ms: 'Tahan <b>klik kiri</b> untuk ketatkan packer' },
    'pr.6':           { en: 'Hold <b>LMB</b> to inject UT-230', zh: '按住 <b>左鍵</b> 注入 UT-230', ja: '<b>左クリック</b>長押しで UT-230 を注入', vi: 'Giữ <b>chuột trái</b> để bơm UT-230', ms: 'Tahan <b>klik kiri</b> untuk suntik UT-230' },
    'pr.7a':          { en: 'Hold <b>LMB</b> to back the packer out', zh: '按住 <b>左鍵</b> 退出止水針', ja: '<b>左クリック</b>長押しでパッカーを抜く', vi: 'Giữ <b>chuột trái</b> để tháo packer', ms: 'Tahan <b>klik kiri</b> untuk tanggalkan packer' },
    'pr.7b':          { en: 'Hold <b>LMB</b> to fill the hole with mortar', zh: '按住 <b>左鍵</b> 以砂漿封孔', ja: '<b>左クリック</b>長押しでモルタル充填', vi: 'Giữ <b>chuột trái</b> để trám lỗ bằng vữa', ms: 'Tahan <b>klik kiri</b> untuk isi lubang dengan mortar' },
    'pr.door':        { en: 'Press <b>LMB</b> to open — ROOF ACCESS', zh: '按 <b>左鍵</b> 開門 — 屋頂通道', ja: '<b>左クリック</b>で開く — 屋上アクセス', vi: 'Nhấn <b>chuột trái</b> để mở — LÊN MÁI', ms: 'Tekan <b>klik kiri</b> untuk buka — AKSES BUMBUNG' },
    'pr.equip':       { en: 'Equip the <b>{tool}</b> — press <b>{n}</b>', zh: '裝備 <b>{tool}</b> — 按 <b>{n}</b>', ja: '<b>{tool}</b>を装備 — <b>{n}</b>キー', vi: 'Trang bị <b>{tool}</b> — nhấn <b>{n}</b>', ms: 'Lengkapkan <b>{tool}</b> — tekan <b>{n}</b>' },

    // ---- ranks ----
    'rk.specialist':  { en: 'Injection specialist', zh: '注入專家', ja: '注入スペシャリスト', vi: 'Chuyên gia bơm keo', ms: 'Pakar suntikan' },
    'rk.certified':   { en: 'Certified applicator', zh: '合格施工員', ja: '認定施工者', vi: 'Thợ thi công có chứng nhận', ms: 'Pemasang bertauliah' },
    'rk.apprentice':  { en: 'Apprentice — re-read the TDS', zh: '學徒 — 請重讀技術資料表', ja: '見習い — TDSを再確認', vi: 'Học việc — đọc lại TDS', ms: 'Perantis — baca semula TDS' }
  };

  function t(key, vars) {
    var rec = S[key];
    var s = rec ? (rec[lang] || rec.en) : key;
    if (vars) {
      for (var k in vars) {
        if (Object.prototype.hasOwnProperty.call(vars, k)) {
          s = s.split('{' + k + '}').join(vars[k]);
        }
      }
    }
    return s;
  }

  // Apply translations to the static markup of the simulator page.
  function applyStatic() {
    document.documentElement.lang = lang === 'zh' ? 'zh-TW' : lang;
    document.querySelectorAll('[data-gi]').forEach(function (n) {
      n.textContent = t(n.getAttribute('data-gi'));
    });
    document.querySelectorAll('[data-gi-html]').forEach(function (n) {
      n.innerHTML = t(n.getAttribute('data-gi-html'));
    });
  }

  window.GI18N = { lang: lang, t: t, applyStatic: applyStatic };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyStatic);
  } else {
    applyStatic();
  }
})();
