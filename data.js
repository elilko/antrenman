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

// Vücut çizimi: yalnızca sağ yarının köşe noktaları, sol yarı aynalanır.
const OUTLINE = '100,46 110,47 111,62 126,70 146,75 156,90 160,120 164,150 172,175 176,212 180,234 174,246 167,236 166,212 154,176 149,150 143,120 140,106 138,130 128,168 134,205 140,240 136,285 128,318 132,350 125,392 120,413 127,427 118,431 106,429 109,410 107,360 109,318 104,262 101,222 100,222';
const FOREARM = '152,153 162,151 169,172 173,205 167,207 158,182';
const FRONT = [
  ['gogus', '102,82 120,80 133,88 136,101 127,113 111,115 102,110'],
  ['onOmuz', '130,76 143,79 148,90 145,103 139,99 135,88'],
  ['yanOmuz', '147,79 154,87 157,100 154,111 149,106 151,92'],
  ['pazi', '144,108 152,114 157,130 157,146 151,147 146,130'],
  ['onKol', FOREARM],
  ['karin', '101,119 113,120 117,140 116,165 111,190 101,206'],
  ['onBacak', '127,212 134,222 137,250 133,285 127,309 121,300 125,262'],
  ['onBacak', '110,281 115,290 118,304 113,311 109,298'],
  ['rectus', '117,212 124,222 123,258 119,297 114,280 112,245'],
  ['icBacak', '102,219 110,221 111,248 109,277 106,268 103,244'],
  ['baldir', '127,326 131,348 127,380 124,355'],
  ['baldir', '110,330 114,352 111,380 108,355'],
];
const BACK = [
  ['ustSirt', '101,58 109,64 122,72 130,80 122,96 113,112 101,132'],
  ['arkaOmuz', '133,77 145,80 149,93 142,102 130,92'],
  ['yanOmuz', '149,81 155,90 157,104 154,113 151,98'],
  ['arkaKol', '143,107 151,109 158,124 159,144 152,148 147,130'],
  ['onKol', FOREARM],
  ['kanat', '126,98 138,107 136,128 128,152 119,160 110,150 106,134 116,114'],
  ['bel', '101,138 106,143 113,160 113,176 101,187'],
  ['yanKalca', '116,181 127,178 134,196 129,201 116,193'],
  ['kalca', '101,194 113,196 129,206 134,219 126,235 110,237 102,229'],
  ['arkaBacak', '114,242 127,240 134,255 129,290 124,314 118,297 114,268'],
  ['arkaBacak', '104,240 111,243 112,270 115,300 110,314 107,285'],
  ['baldir', '110,326 118,320 128,328 131,350 125,380 118,388 111,375 108,350'],
];

// Bir setin kas kas puanı: pay × tükenişe yakınlık × tekrar katsayısı
function scoreSet(shares, reps, rir) {
  const f = RIR_FACTOR[Math.min(6, Math.max(0, rir))] * repFactor(reps);
  const out = {};
  for (const k in shares) if (shares[k] > 0) out[k] = shares[k] * f;
  return out;
}
