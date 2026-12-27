'use strict';
// Kaslar, hareketler ve puan formülü. Payları değiştirmek için uygulamadaki Ayarlar'ı da kullanabilirsin.

const MUSCLES = {
  gogus: 'Göğüs',
  onOmuz: 'Ön omuz',
  yanOmuz: 'Yan omuz',
  arkaOmuz: 'Arka omuz',
  kanat: 'Kanat',
  ustSirt: 'Üst sırt',
  bel: 'Bel',
  pazi: 'Pazı',
  arkaKol: 'Arka kol',
  onKol: 'Ön kol',
  karin: 'Karın',
  kalca: 'Kalça',
  yanKalca: 'Yan kalça',
  onBacak: 'Ön bacak',
  rectus: 'Rectus femoris',
  arkaBacak: 'Arka bacak',
  icBacak: 'İç bacak',
  baldir: 'Baldır',
};

const GROUPS = ['Göğüs', 'Sırt', 'Omuz', 'Kol', 'Bacak ve kalça', 'Karın ve bel'];

// [kimlik, ad, grup no, 1 puan alan kaslar, 0,5 puan alan kaslar, dayanak, ek]
// dayanak: '' = tahmin, '*' = ölçüm, 'pazi' gibi kas adı = yalnızca o kas için ölçüm
const RAW = [
  ['bench', 'Bench press', 0, 'gogus', 'onOmuz arkaKol', 'arkaKol'],
  ['incline-bench', 'Incline bench press', 0, 'gogus onOmuz', 'arkaKol', ''],
  ['db-bench', 'Dumbbell bench press', 0, 'gogus', 'onOmuz arkaKol', ''],
  ['chest-press', 'Chest press makinesi', 0, 'gogus', 'onOmuz arkaKol', ''],
  ['fly', 'Fly / pec deck', 0, 'gogus', 'onOmuz', ''],
  ['dips-chest', 'Dips, göğüs odaklı', 0, 'gogus', 'arkaKol onOmuz', '', { bw: 1, note: 'Gövde öne eğik' }],
  ['dips-triceps', 'Dips, triceps odaklı', 0, 'arkaKol', 'gogus onOmuz', '', { bw: 1, note: 'Gövde dik' }],
  ['pushup', 'Şınav', 0, 'gogus', 'onOmuz arkaKol', '', { bw: 1 }],

  ['pullup', 'Barfiks', 1, 'kanat', 'ustSirt pazi', '', { bw: 1 }],
  ['pulldown', 'Lat pulldown', 1, 'kanat', 'ustSirt pazi', ''],
  ['bb-row', 'Barbell row', 1, 'kanat ustSirt', 'pazi arkaOmuz bel', ''],
  ['db-row', 'Dumbbell row', 1, 'kanat ustSirt', 'pazi arkaOmuz', 'pazi'],
  ['cable-row', 'Seated cable row', 1, 'kanat ustSirt', 'pazi arkaOmuz', ''],
  ['tbar-close', 'Chest supported T-bar row, dar', 1, 'kanat ustSirt', 'pazi arkaOmuz', '', { note: 'Dirsekler gövdeye yakın' }],
  ['tbar-wide', 'Chest supported T-bar row, geniş', 1, 'ustSirt arkaOmuz', 'kanat pazi', '', { note: 'Göğse çekiş, dirsekler açık' }],
  ['straight-arm', 'Straight-arm pulldown', 1, 'kanat', '', ''],
  ['shrug', 'Shrug', 1, 'ustSirt', 'onKol', ''],
  ['kelso-supported', 'Kelso shrug, göğüs destekli', 1, 'ustSirt', '', ''],
  ['kelso', 'Kelso shrug, desteksiz', 1, 'ustSirt', 'bel', '', { note: 'Gövde öne eğik' }],

  ['ohp', 'Overhead press', 2, 'onOmuz', 'yanOmuz arkaKol', ''],
  ['db-press', 'Dumbbell shoulder press', 2, 'onOmuz', 'yanOmuz arkaKol', ''],
  ['lateral', 'Lateral raise', 2, 'yanOmuz', '', '*'],
  ['reverse-fly', 'Reverse fly', 2, 'arkaOmuz', 'ustSirt', ''],
  ['face-pull', 'Face pull', 2, 'arkaOmuz', 'ustSirt', ''],

  ['db-curl', 'Dumbbell curl', 3, 'pazi', '', '*'],
  ['bb-curl', 'Barbell curl', 3, 'pazi', '', ''],
  ['preacher', 'Preacher curl', 3, 'pazi', '', '*'],
  ['incline-curl', 'Incline curl', 3, 'pazi', '', '*'],
  ['hammer', 'Hammer curl', 3, 'pazi', 'onKol', ''],
  ['pushdown', 'Triceps pushdown', 3, 'arkaKol', '', '*'],
  ['overhead-ext', 'Overhead triceps extension', 3, 'arkaKol', '', '*', { note: 'Bir çalışmada pushdown’dan daha çok büyütmüş' }],
  ['lying-ext', 'Lying triceps extension', 3, 'arkaKol', '', '*'],
  ['close-bench', 'Dar tutuş bench press', 3, 'gogus arkaKol', 'onOmuz', ''],
  ['wrist-curl', 'Wrist curl', 3, 'onKol', '', ''],

  ['squat', 'Squat', 4, 'onBacak kalca icBacak', '', '*'],
  ['front-squat', 'Front squat', 4, 'onBacak kalca', 'icBacak', ''],
  ['hack-squat', 'Hack squat', 4, 'onBacak kalca', 'icBacak', ''],
  ['leg-press', 'Leg press', 4, 'onBacak kalca', 'icBacak', '*'],
  ['bulgarian', 'Bulgarian split squat', 4, 'onBacak kalca', 'icBacak', ''],
  ['lunge', 'Lunge', 4, 'onBacak kalca', 'icBacak', ''],
  ['leg-ext', 'Leg extension', 4, 'onBacak rectus', '', '*'],
  ['seated-curl', 'Seated leg curl', 4, 'arkaBacak', '', '*', { note: 'Bir çalışmada lying’den daha çok büyütmüş' }],
  ['lying-curl', 'Lying leg curl', 4, 'arkaBacak', '', '*'],
  ['rdl', 'Romanian deadlift', 4, 'arkaBacak kalca', 'bel', ''],
  ['deadlift', 'Deadlift', 4, 'kalca arkaBacak bel', 'onBacak icBacak ustSirt onKol', ''],
  ['hip-thrust', 'Hip thrust', 4, 'kalca', 'onBacak icBacak', 'kalca'],
  ['adductor', 'Adductor makinesi', 4, 'icBacak', '', ''],
  ['abductor', 'Abductor makinesi', 4, 'yanKalca', '', ''],
  ['standing-calf', 'Ayakta calf raise', 4, 'baldir', '', ''],
  ['seated-calf', 'Oturarak calf raise', 4, 'baldir', '', ''],

  ['crunch', 'Crunch / cable crunch', 5, 'karin', '', '', { bw: 1 }],
  ['leg-raise', 'Leg raise', 5, 'karin', '', '', { bw: 1 }],
  ['backext-hip', 'Back extension, kalça odaklı', 5, 'kalca', 'arkaBacak bel', '', { bw: 1, note: 'Sırt sabit, hareket kalçadan' }],
  ['backext-low', 'Back extension, bel odaklı', 5, 'bel', 'kalca arkaBacak', '', { bw: 1, note: 'Bel bükülüp açılıyor' }],
];

const BUILTIN = RAW.map(([id, name, group, main, side, evidence, extra]) => {
  const shares = {};
  main.split(' ').filter(Boolean).forEach(k => { shares[k] = 1; });
  side.split(' ').filter(Boolean).forEach(k => { shares[k] = 0.5; });
  return { id, name, group, shares, evidence, ...extra };
});

// Tükenişe kalan tekrar: 0, 1, 2, 3, 4, 5, 6+
const RIR_FACTOR = [1, 1, 1, 0.9, 0.8, 0.7, 0.5];

function repFactor(reps) {
  if (reps < 4) return 0.7;
  if (reps <= 30) return 1;
  return 0.5;
}

// Isı haritası basamakları (puan = etkili set).
// Hafta: Pelland ve ark. 2025 (4 = ölçülebilir en düşük miktar, 5-10, 11-18, 19+ basamakları).
// Gün: Remmert ve ark. ön baskısı (yaklaşık 11 setten sonra ek fayda belirsiz); 2 ve 5 sınırları tahmin.
const HEAT = { day: [2, 5, 11], week: [4, 11, 19] };
const HEAT_NAMES = ['Yok', 'Hafif', 'Orta', 'Yüksek', 'Çok yüksek'];
function heatLevel(points, mode) {
  if (!(points > 0)) return 0;
  const p = Math.round(points * 100) / 100;
  return 1 + HEAT[mode].filter(x => p >= x).length;
}

// Vücut çizimi: sağ yarının köşe noktaları (x = ortadan uzaklık), sol yarı aynalanır.
// Sonunda ! olan nokta sivri köşedir. Kimliği boş olan parçalar puan almayan bölgelerdir.
const HEAD = '0,12 20,16 34,34 37,60 41,64 40,80 34,86 28,104 14,119 0,123';
const OUTLINE = '0,104! 25,104 26,134 42,149 74,161 106,170 129,193 141,228 143,264 149,304 156,340 163,366 174,398 179,436 177,484 179,524 192,550 196,582 194,612 184,636 172,640 162,630 158,602 152,606 144,594 148,562 156,528 146,482 132,432 124,392 121,360 113,324 105,290 100,262! 104,284 100,318 90,356 82,392 86,424 97,458 107,502 109,552 103,606 90,652 83,684 84,710 93,744 93,784 84,828 74,860 80,878 88,892 74,899 50,898 44,884 49,858 42,816 34,776 32,738 37,704 35,674 27,630 15,562 6,506 0,472!';
const HAND_FOOT = [
  ['', '159,532! 177,530! 190,556 192,580! 176,586 160,580!'],
  ['', '184,587! 192,584! 193,606 188,624 184,606'],
  ['', '176,590! 182,588! 183,612 180,634 175,612'],
  ['', '168,590! 174,590! 174,614 171,636 167,612'],
  ['', '160,585! 166,589! 166,608 163,625 160,604'],
  ['', '156,546! 150,566 147,590 152,599 157,580 158,556!'],
  ['', '52,868! 72,868! 84,889 62,896 48,888'],
];
const FRONT = [
  ...HAND_FOOT,
  ['', '6,140! 22,118 25,134 14,160 5,168!'],
  ['ustSirt', '29,140! 46,153 78,164! 52,167 27,160!'],
  ['gogus', '4,184! 24,174 58,171 84,177 96,190! 72,201 36,203 4,206!'],
  ['gogus', '4,211! 36,208 74,206 99,195! 106,218 100,244 80,261 48,267 20,262 4,250!'],
  ['onOmuz', '83,170! 104,173 119,190 123,218 116,246 106,258! 108,228 101,194'],
  ['yanOmuz', '111,175! 129,195 139,228 140,260 131,284! 121,256 127,222 121,192'],
  ['pazi', '109,264! 119,254 129,280 141,316 146,346 139,364! 127,350 115,314'],
  ['arkaKol', '134,288! 142,272 148,306 154,344! 144,318'],
  ['onKol', '149,350! 161,368 172,400 176,438 172,484! 162,440 151,396'],
  ['onKol', '125,362! 142,370 155,410 166,456 173,520! 160,520 148,476 134,428'],
  ['', '62,272! 82,266 98,266! 92,278 72,286'],
  ['', '58,290! 78,287 98,278! 94,296 72,304'],
  ['', '54,308! 76,306 95,298! 90,320 68,326'],
  ['kanat', '103,266! 103,292 97,322! 99,290'],
  ['karin', '4,276! 18,271 40,273 45,286 40,300 20,303 4,302!'],
  ['karin', '4,307! 22,307 41,304 45,318 41,333 20,336 4,335!'],
  ['karin', '4,340! 22,340 41,337 43,352 39,369 20,372 4,371!'],
  ['karin', '4,376! 22,376 39,373 40,398 31,428 16,452 4,466!'],
  ['', '49,330! 68,331 89,324! 84,356 77,390 80,420 66,434 44,436! 47,400 48,360'],
  ['yanKalca', '82,424! 92,442 100,474! 86,462'],
  ['onBacak', '94,472! 104,508 105,554 98,606 84,654! 76,636 82,580 84,520'],
  ['rectus', '64,446! 80,474 81,524 77,584 66,646! 54,618 47,562 50,496'],
  ['onBacak', '43,566! 52,616 64,650 62,668 48,670 36,646 36,606'],
  ['icBacak', '7,480! 26,466 46,470 47,506 42,554 34,600! 22,572 13,526'],
  ['', '46,462! 60,442 48,488 42,560 34,630! 38,560 45,500'],
  ['', '50,682! 62,676 74,684 74,702 62,712 51,703'],
  ['baldir', '81,714! 90,746 90,784 82,826! 82,770'],
  ['', '64,720! 78,734 80,780 73,828 64,852! 60,790'],
  ['baldir', '41,712! 54,738 56,780 50,826! 40,784 36,744'],
];
const BACK = [
  ...HAND_FOOT,
  ['ustSirt', '2,112! 20,118 25,140 46,155 88,168! 66,180 46,192 34,226 18,272 2,306!'],
  ['ustSirt', '52,196! 74,184 92,190 105,218 100,234 72,238 40,232!'],
  ['arkaOmuz', '86,173! 108,174 123,194 126,222 117,246! 106,216 94,190'],
  ['yanOmuz', '114,177! 130,196 140,228 140,258 133,266! 131,222'],
  ['arkaKol', '104,250! 117,250 127,284 134,326! 122,326 110,290'],
  ['arkaKol', '122,248! 137,264 147,302 154,340! 140,332 131,290'],
  ['', '124,336! 138,336 152,346! 146,360 128,358'],
  ['onKol', '152,352! 164,372 175,404 177,442 174,506! 165,462 156,408'],
  ['onKol', '125,364! 144,362 153,404 163,456 169,518! 158,518 146,474 132,424'],
  ['kanat', '38,238! 70,244 101,240! 104,274 100,314 86,352 60,386! 40,360 22,322 24,280'],
  ['bel', '3,314! 18,330 36,364 54,392 46,414 22,428 3,440!'],
  ['', '66,388! 87,356 81,392 85,420 62,414!'],
  ['yanKalca', '50,420! 82,424 96,456 102,488! 78,464 42,434'],
  ['kalca', '3,448! 28,436 62,456 94,484 102,514 82,540 46,548 16,538 3,514!'],
  ['icBacak', '8,530! 18,552 26,600 32,646! 18,590'],
  ['arkaBacak', '22,548! 50,554 55,600 58,646 45,684! 36,644 28,592'],
  ['arkaBacak', '56,554! 82,548 98,534! 101,582 92,630 82,684! 66,648 60,600'],
  ['', '104,526! 106,560 100,606 90,646! 100,590'],
  ['baldir', '40,692! 54,694 60,734 58,786 47,804 37,776 34,736'],
  ['baldir', '64,694! 78,698 91,742 90,782 76,800 65,780'],
  ['baldir', '46,812! 60,800 80,808 74,838 66,856! 53,854'],
];

// Bir setin kas kas puanı: pay × tükenişe yakınlık × tekrar katsayısı
function scoreSet(shares, reps, rir) {
  const f = RIR_FACTOR[Math.min(6, Math.max(0, rir))] * repFactor(reps);
  const out = {};
  for (const k in shares) if (shares[k] > 0) out[k] = shares[k] * f;
  return out;
}
