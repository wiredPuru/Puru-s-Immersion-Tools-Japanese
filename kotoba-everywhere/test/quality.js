const load = require('./node_bg');
const words = `食べる 飲む 走る 見る 行く 来る 勉強 本 猫 犬 水 家 車 電車 学校 先生 友達 時計 銀行 大きい 小さい 静か 早く 綺麗 書く 読む 話す 聞く 買う 待つ 死ぬ 遊ぶ 泳ぐ 帰る 寝る 起きる 仕事 時間 世界 言葉 映画 音楽 写真 部屋 窓 机 椅子 空 海 山 川 雨 雪 花 木 手 目 耳 口 頭 心 夢 愛 戦う 守る 剣 魔法 王 城 力 速い 強い 美しい 楽しい 難しい 簡単 便利 大切 一緒 いつも たくさん 時々 すぐ 見せる 教える 覚える 忘れる 始める 終わる 使う 作る 考える 思う 分かる 知る 持つ 歩く 立つ 座る 開ける 閉める 入る 出る 会う 住む 働く 休む 歌う 踊る 笑う 泣く 怒る 決める 選ぶ 送る 届く 落ちる 消える 変わる 違う`.split(' ').map(w => [w, 'KNOWN', '']);
(async () => {
  const bg = load(words);
  const r = await bg.send({ type: 'ke-build', force: true });
  console.log(r);
  const idx = bg.store.local.index;
  const show = w => console.log(w.padEnd(10), (idx.en[w] || []).map(c => `${c[0]}(${c[1]}) ${c[2]}/${c[3]} ${c[4]}`).join(' | '));
  for (const w of 'eat drink run see watch look go come study book cat dog water house home car train school teacher friend clock bank big small quiet quickly soon pretty clean write read speak talk listen hear buy wait die play swim return sleep wake job work time world word movie music photo room window desk chair sky sea mountain river rain snow flower tree hand eye ear mouth head heart mind dream love fight protect sword magic king castle power strength fast strong beautiful fun difficult easy useful important together always often sometimes immediately show teach remember forget begin start end finish use make create think know understand hold have walk stand sit open close enter leave meet live rest sing dance laugh smile cry angry decide choose send arrive fall disappear change differ wrong'.split(' ')) show(w);
  const lk = await bg.send({ type: 'ke-lookup', words: ['ate', 'running', 'books', 'watched', 'studies', 'children', 'bigger'] });
  console.log(JSON.stringify(lk.known).slice(0, 800));
})();
