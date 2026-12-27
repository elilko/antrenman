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
  if (reps < 5) return 0.7;
  if (reps <= 30) return 1;
  return 0.5;
}

// Bir setin kas kas puanı: pay × tükenişe yakınlık × tekrar katsayısı
function scoreSet(shares, reps, rir) {
  const f = RIR_FACTOR[Math.min(6, Math.max(0, rir))] * repFactor(reps);
  const out = {};
  for (const k in shares) if (shares[k] > 0) out[k] = shares[k] * f;
  return out;
}
