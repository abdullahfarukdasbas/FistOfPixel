// Kampanya hikayesi: bölümler arası kısa ara sahneler (CutsceneScene oynatır).
//
// Anahtar = girilen bölüm kimliği (village = giriş sahnesi), 'ending' = Omega Çekirdek sonrası final.
// Satır: { who, text, pose? }
//   who  : 'n' (anlatıcı) · 'hero' (seçili karakter) · ACTORS içindeki bir kimlik
//   text : düz metin veya karaktere göre { rook, kira, titan }; {HERO} seçili karakterin adıyla değişir
//   pose : konuşanın o satırdaki pozu (ACTORS[...].poses / kahraman pozları)
// Sahne: { theme, music, cast?, lines }
//   cast : sahne açılırken sağda duran karakter (yoksa ilk konuşan yan karakter girer)
// Yazım: PixelFont yalnızca büyük ASCII harf içerir; Türkçe karakter kullanılmaz.

/** Yan karakterler: sprite öneki, boşta kareleri, isim rengi. */
export const ACTORS = Object.freeze({
  milo: { name: 'TUCCAR MILO', color: '#feae34', frames: ['merchant0', 'merchant1'], poses: { wave: ['merchant2', 'merchant0'] } },
  thug: { name: 'HAYDUT', color: '#e43b44', frames: ['thug_idle0', 'thug_idle1'], poses: { attack: ['thug_windup', 'thug_attack'] } },
  gunner: { name: 'NISANCI', color: '#e43b44', frames: ['gunner_idle0', 'gunner_idle1'] },
  ninja: { name: 'GOLGE NINJA', color: '#8b4bb8', frames: ['ninja_idle0', 'ninja_idle1'] },
  bomber: { name: 'BOMBACI', color: '#f77622', frames: ['bomber_idle0', 'bomber_idle1'], poses: { attack: ['bomber_windup', 'bomber_idle0'] } },
  commander: { name: 'DEMIR KOMUTAN', color: '#ff6b2b', frames: ['boss1_idle0', 'boss1_idle1'], poses: { roar: ['boss1_roar', 'boss1_idle0'] } },
  champion: { name: 'KALKANLI SAMPIYON', color: '#feae34', frames: ['champion_idle0', 'champion_idle1'], poses: { hurt: ['champion_hurt', 'champion_hurt'] } },
  emperor: { name: 'SIBER IMPARATOR', color: '#ff4d4d', frames: ['emperor1_idle0', 'emperor1_idle1'],
    poses: { cast: ['emperor1_cast', 'emperor1_idle0'], roar: ['emperor1_roar', 'emperor1_idle1'] } },
  shadow: { name: 'GOLGE SUIKASTCI', color: '#ff7aff', frames: ['shadow1_idle0', 'shadow1_idle1'], poses: { clone: ['shadow1_clone', 'shadow1_idle0'] } },
  omega: { name: 'OMEGA CEKIRDEK', color: '#c85aff', frames: ['omega1_idle0', 'omega1_idle1'], float: 22, poses: { charge: ['omega1_charge', 'omega1_idle1'] } },
  // F5 boss sonrası sahneler: yenik pozlar
  commanderDown: { name: 'DEMIR KOMUTAN', color: '#ff6b2b', frames: ['boss1_hurt', 'boss1_hurt'] },
  emperorDown: { name: 'SIBER IMPARATOR', color: '#ff4d4d', frames: ['emperor3_hurt', 'emperor3_hurt'] },
  shadowDown: { name: 'GOLGE SUIKASTCI', color: '#ff7aff', frames: ['shadow2_hurt', 'shadow2_hurt'] },
  // F5 yan karakterler: köyde kurtarılan köylüler (villagerSprites)
  hasan: { name: 'CIFTCI HASAN', color: '#9ad04a', frames: ['villager0_idle0', 'villager0_idle1'],
    poses: { wave: ['villager0_wave0', 'villager0_wave1'], cheer: ['villager0_cheer', 'villager0_idle0'] } },
  ayse: { name: 'AYSE TEYZE', color: '#ff7a6a', frames: ['villager1_idle0', 'villager1_idle1'],
    poses: { wave: ['villager1_wave0', 'villager1_wave1'], cheer: ['villager1_cheer', 'villager1_idle0'] } },
  osman: { name: 'OSMAN DEDE', color: '#d8d4e8', frames: ['villager2_idle0', 'villager2_idle1'],
    poses: { wave: ['villager2_wave0', 'villager2_wave1'], cheer: ['villager2_cheer', 'villager2_idle0'] } },
});

/** Yan karakterlerin oyun içi tipleri (köylü modeli) — Level.addFriend ve kafesler aynı sırayı kullanır. */
export const FRIENDS = Object.freeze({
  hasan: Object.freeze({ type: 0, name: 'HASAN' }),
  ayse: Object.freeze({ type: 1, name: 'AYSE TEYZE' }),
  osman: Object.freeze({ type: 2, name: 'OSMAN DEDE' }),
});

export const STORY = Object.freeze({
  // ---------------- GIRIS (Bölüm 1 öncesi) ----------------
  village: {
    theme: 'village', music: 'village', cast: 'thug',
    lines: [
      { who: 'n', text: 'PIKSEL VADISI... YILLARDIR HUZUR ICINDE YASAYAN KUCUK BIR KOY.' },
      { who: 'n', text: 'TA KI BIR GECE GOKYUZUNU DEMIR LEJYONUN ATESI SARANA DEK.' },
      { who: 'thug', pose: 'attack', text: 'KOYU BOSALTIN! IMPARATOR PIKSEL KRISTALLERINI ISTIYOR!' },
      { who: 'milo', pose: 'wave', text: '{HERO}! HAYDUTLAR KOYLULERI KAFESLERE KILITLEDI! UCU DE KOYDE BIR YERDE.' },
      { who: 'hero', pose: 'guard', text: {
        rook: 'KIMSE BENIM KOYUMA DOKUNAMAZ. HADI BAKALIM!',
        kira: 'GOLGELERDEN CIKMA VAKTI. HEPSI BIRER BIRER DUSECEK.',
        titan: 'ZIRHIM HAZIR. ONLARI BIR DUVAR GIBI DURDURACAGIM!',
      } },
      { who: 'milo', text: 'KAFESLERI KIRMADAN KOY CIKISI ACILMAZ. EVLER YANIYOR, CATILARI KULLAN!' },
      { who: 'milo', text: 'DUKKANIM HEMEN SURADA. YOL BOYUNCA DA KURACAGIM. ALTIN TOPLA, GUCLEN!' },
      { who: 'n', text: 'HER BOLUMDE 3 PIKSEL KRISTALI SAKLI. ZOR YOLLARA BAK...' },
    ],
  },

  // ---------------- KISIM 1 ----------------
  castle: {
    theme: 'castle', music: 'castle',
    lines: [
      { who: 'n', text: 'HAYDUTLARIN IZI, VADIYE TEPEDEN BAKAN ESKI KALEYE CIKIYORDU.' },
      { who: 'milo', text: 'IC KAPI KILITLI. ANAHTAR ZINDANDA, MUHAFIZ ODASINDA OLMALI.' },
      { who: 'milo', text: 'SONRA SALTERLE ASMA KOPRUYU INDIR. KOMUTAN AVLUNUN ARDINDA!' },
      { who: 'commander', pose: 'roar', text: 'BIR KOYLU MU? KALEMI TEK BASINA MI ALACAK? HA HA HA!' },
      { who: 'hero', pose: 'guard', text: 'KOYLULERI BIRAK, KOMUTAN. YOKSA O ZIRHI PARCA PARCA SOKERIM.' },
    ],
  },
  sewer: {
    theme: 'sewer', music: 'sewer',
    lines: [
      { who: 'n', text: 'DEMIR KOMUTAN DUSTU... AMA KOYLULER KALEDE DEGILDI.' },
      { who: 'milo', text: 'ZINDANDAKI BIR MAHKUM KONUSTU: ESIRLERI KANALIZASYONDAN KACIRMISLAR!' },
      { who: 'hero', text: 'O ZAMAN ASAGI INIYORUZ. KOKUSU DA CABASI.' },
      { who: 'milo', text: 'IKI ESIR HUCRESI VAR. BIRINI ACINCA SIFON KAPAGI DA ACILIR, EN DIBE INERSIN.' },
      { who: 'n', text: 'ASIT HAVUZLARINA DIKKAT... BURADA TEK YANLIS ADIM, SON ADIMDIR.' },
    ],
  },
  forest: {
    theme: 'forest', music: 'forest',
    lines: [
      { who: 'n', text: 'KANALIZASYONUN CIKISI, SISLE KAPLI KADIM BIR ORMANA ACILIYORDU.' },
      { who: 'gunner', text: 'SAMPIYONA HABER VERIN! TAKIPCI ORMANA GIRDI!' },
      { who: 'milo', text: 'IKI YOL VAR: AGAC TEPELERI HIZLI AMA KOPRULER CURUK. ALT YOL GUVENLI AMA UZUN.' },
      { who: 'champion', text: 'KALKANIMI HICBIR YUMRUK DELEMEDI. SENINKI DE DELEMEYECEK.' },
      { who: 'hero', pose: 'guard', text: 'ONDEN DELEMIYORSAM... ARKANA GECERIM.' },
    ],
  },
  train: {
    theme: 'train', music: 'train',
    lines: [
      { who: 'n', text: 'SAMPIYONUN SOZLERI DOGRU CIKTI: ZIRHLI TREN ISTASYONDAN AYRILMAK UZEREYDI.' },
      { who: 'milo', pose: 'wave', text: 'TREN KALKIYOR! ON VAGONA KADAR ILERLE, LOKOMOTIFTEKI FRENI CEK!' },
      { who: 'hero', text: 'BILETIM YOK AMA YUMRUGUM VAR.' },
      { who: 'n', text: 'ARKA VAGONLARDA PATLAYICI YUKLU... VE FITIL COKTAN YANIYORDU.' },
    ],
  },
  factory: {
    theme: 'factory', music: 'factory',
    lines: [
      { who: 'n', text: 'ZIRHLI TREN, DUMANLAR ICINDEKI DEMIR FABRIKAYA GIRDI.' },
      { who: 'milo', text: 'ESIRLERI BURADA CALISTIRIYORLAR... PIKSEL KRISTALLERINI ISLEMEK ICIN.' },
      { who: 'hero', text: 'KRISTALLER NE ISE YARIYOR?' },
      { who: 'milo', text: 'BILMIYORUM. AMA HEPSI GOKYUZU KULESINE TASINIYOR.' },
      { who: 'milo', text: 'DORT KANATTA DORT JENERATOR VAR. HEPSINI PATLAT, FABRIKA DURSUN!' },
      { who: 'n', text: 'HER JENERATORLE ISIKLAR BIRAZ DAHA SONECEK... VE MAKINELER YAVASLAYACAK.' },
    ],
  },
  skytower: {
    theme: 'sky_tower', music: 'skytower',
    lines: [
      { who: 'n', text: 'ESIRLER SERBEST KALDI. AMA KRISTALLER COKTAN YUKARI GONDERILMISTI.' },
      { who: 'milo', text: 'KULE BULUTLARI DELIYOR. ISKELELERI TIRMAN, RUZGARA KAPILMA!' },
      { who: 'milo', text: 'ORTADAKI YUK ASANSORU ZIRVEYE CIKAR. AMA HER KATTA DURUR... SAVUN ONU!' },
      { who: 'ninja', text: 'IMPARATORUN GOLGELERI SENI ZIRVEDE BEKLIYOR.' },
      { who: 'hero', pose: 'punch', text: 'HER BASAMAKTA BIR NINJA... GUZEL BIR ISINMA OLUR.' },
    ],
  },
  citadel: {
    theme: 'imperial_citadel', music: 'citadel', cast: 'emperor',
    lines: [
      { who: 'n', text: 'KULENIN TEPESINDEN, KIZIL GOK ALTINDAKI IMPARATORLUK KALESI GORUNDU.' },
      { who: 'emperor', pose: 'cast', text: 'DEMEK KRISTALLERIMIN PESINDEKI O INATCI KOYLU SENSIN.' },
      { who: 'emperor', pose: 'roar', text: 'OMEGA CEKIRDEGI UYANDIGINDA BU DUNYA BENIM DUZENIMLE ISLEYECEK!' },
      { who: 'emperor', text: 'TAHTIMA ULASMAK ISTIYORSAN UC MUHAFIZ SINAVIMI GEC. TABII YASARSAN.' },
      { who: 'hero', pose: 'guard', text: 'SENIN DUZENIN ATES VE ZINCIR. BUGUN BITIYOR.' },
      { who: 'milo', text: 'HER SINAVIN SONUNDA BIR MUHUR VAR. KIR, KAPI ACILSIN. SON DUKKANIM TAHTIN ONUNDE.' },
    ],
  },

  // ---------------- KISIM 2 ----------------
  desert: {
    theme: 'desert', music: 'desert', act: 'KISIM 2',
    lines: [
      { who: 'n', text: 'SIBER IMPARATOR DUSTU. AMA TAHT ODASINDA ESKI BIR HARITA BULUNDU...' },
      { who: 'milo', text: 'HARITA UC PARCAYA YIRTILMIS. PARCALARI BUL, TAPINAGIN KAPISI ACILSIN!' },
      { who: 'milo', text: 'DUKKANIMI VAHAYA KURDUM. KUM FIRTINASI GELIRSE YAKININDA KAL.' },
      { who: 'n', text: 'IMPARATOR SADECE BIR PIYONDU. ASIL EMIRLER COKTAN BASKA YERDEN GELIYORDU.' },
      { who: 'bomber', pose: 'attack', text: 'IMPARATOR MI? KIMIN UMURUNDA! ARTIK CEKIRDEK EMIR VERIYOR!' },
      { who: 'hero', text: 'BIR MAKINE MI? ...O ZAMAN FISINI CEKERIZ.' },
    ],
  },
  harbor: {
    theme: 'harbor', music: 'harbor',
    lines: [
      { who: 'n', text: 'COLDEKI IZLER, KRISTALLERIN GEMIYLE KACIRILDIGI GECE LIMANINA ULASIYORDU.' },
      { who: 'milo', text: 'BES KARGO CEKIRDEGIN PARCALARIYLA DOLU. GEMI KALKMADAN HEPSINI PATLAT!' },
      { who: 'milo', text: 'ZAMAN YOK, DUKKAN DA YOK. DRONLARA DIKKAT!' },
      { who: 'hero', pose: 'uppercut', text: 'UCAN TENEKELER... APARKATIM ONLARI BEKLIYOR.' },
    ],
  },
  glacier: {
    theme: 'glacier', music: 'glacier',
    lines: [
      { who: 'n', text: 'SON GEMI KUZEYE, BUZUL ZIRVESINDEKI GIZLI USSE DOGRU YOL ALDI.' },
      { who: 'milo', text: 'ZIRVEDEKI USTE ALARM VAR. CALARSA DAG COKER... CIG GELIRSE ARKANA BAKMADAN KOS!' },
      { who: 'hero', text: {
        rook: 'SOGUK MU? ISINANA KADAR DOVUSURUM.',
        kira: 'SOGUK BENI YAVASLATMAZ. ONLARI YAVASLATIR.',
        titan: 'ZIRHIMIN ICI SICAK. ONLARINKI DEGIL.',
      } },
    ],
  },
  neoncity: {
    theme: 'neon_city', music: 'neoncity', cast: 'shadow',
    lines: [
      { who: 'n', text: 'BUZUL USSUNDEKI SINYAL, NEON ISIKLI BIR SEHRIN CATILARINA UZANIYORDU.' },
      { who: 'shadow', text: 'SENI KULEDEN BERI IZLIYORUM, {HERO}.' },
      { who: 'shadow', pose: 'clone', text: 'OMEGA SENI DURDURMAM ICIN BANA YENI BIR BEDEN VERDI. HATTA IKI.' },
      { who: 'hero', pose: 'guard', text: 'YENI BEDEN, ESKI HATA: KARSINA BENI ALMAK.' },
      { who: 'shadow', text: 'YAKALAYABILIRSEN... CATILARDA BEKLIYORUM.' },
      { who: 'milo', text: 'KAMYONETIMLE SEHRE GIRDIM. BOSS CATISINDAN ONCE BENI BUL!' },
    ],
  },
  volcano: {
    theme: 'volcano', music: 'volcano',
    lines: [
      { who: 'n', text: 'KOORDINATLAR, ATES SOLUYAN BIR DAGIN ICINDEKI MADENI GOSTERIYORDU.' },
      { who: 'milo', text: 'CEKIRDEK ENERJISINI MAGMADAN EMIYOR. CIKIS SAFTIN TEPESINDE!' },
      { who: 'milo', text: 'VAGONA BIN, RAYLARI GEC. SAFTA GIRINCE LAV YUKSELIR... DURMAK YOK!' },
      { who: 'hero', text: 'SICAK BIR GUN OLACAK.' },
    ],
  },
  biolab: {
    theme: 'biolab', music: 'biolab',
    lines: [
      { who: 'n', text: 'MADENIN DERINLIKLERINDE, CAM KAPSULLERLE DOLU BIR LABORATUVAR VARDI.' },
      { who: 'milo', text: 'ASKERLERI KAPSULLERDE URETIYORLAR... CAMLAR KIRILMADAN ACELE ET!' },
      { who: 'n', text: 'BIRDEN ISIKLAR SONDU. KARANLIKTA YALNIZCA EL FENERI KALDI.' },
      { who: 'milo', text: 'UC GUC SALTERINI AC! HER BIRI ISIGI BIRAZ GERI GETIRIR.' },
      { who: 'hero', pose: 'jump', text: 'KENDIMI HAFIF HISSEDIYORUM. YUMRUKLARIM DEGIL AMA.' },
    ],
  },
  station: {
    theme: 'space_station', music: 'station',
    lines: [
      { who: 'n', text: 'LABORATUVARIN ROKET RAMPASI TEK BIR YERE GIDIYORDU: YORUNGEDEKI UZAY ISTASYONU.' },
      { who: 'milo', text: 'KONTROL ODASI KILITLI. ISTASYONUN ETRAFINDAN DOLAS, PANELE ULAS.' },
      { who: 'milo', text: 'HAVA KILIDI ACILINCA HER SEY UZAYA CEKILIR... ZEMINE TUTUN!' },
      { who: 'milo', text: 'BEN BURADA KALIYORUM {HERO}. O KAPSULE SADECE SEN SIGARSIN.' },
      { who: 'milo', pose: 'wave', text: 'DONDUGUNDE SANA BEDAVA TAVUK VAR. SOZ!' },
      { who: 'hero', text: 'BU SOZU TUTUYORUM, MILO.' },
    ],
  },
  omega: {
    theme: 'omega_reactor', music: 'omega', cast: 'omega',
    lines: [
      { who: 'n', text: 'ISTASYONUN KALBINDE, MOR BIR ISIKLA ATAN OMEGA REAKTORU UYANIYORDU.' },
      { who: 'omega', text: '...YABANCI TESPIT EDILDI. KOD ADI: {HERO}.' },
      { who: 'omega', pose: 'charge', text: 'TUM KRISTALLER EMILDI. VADI, YENI DUZENIN ILK PIKSELI OLACAK.' },
      { who: 'hero', pose: 'guard', text: 'O VADI BENIM EVIM. VE EVIMDE KURALLARI BEN KOYARIM.' },
      { who: 'n', text: 'REAKTOR ASIRI ISINIYOR! SAYAC BITMEDEN CEKIRDEGE IN!' },
    ],
  },

  // ---------------- F5: BOSS SONRASI KISA SAHNELER (anahtar: after_<bölüm>) ----------------
  // LevelScene._showComplete: boss yenilince Bölüm Tamamlandı ekranından önce oynar (kart yok).
  after_castle: {
    theme: 'castle', music: 'castle', cast: 'commanderDown',
    lines: [
      { who: 'commanderDown', text: 'BU... IMKANSIZ. BIR KOYLUYE MI YENILDIM?' },
      { who: 'hero', pose: 'guard', text: 'KOYLULER NEREDE, KOMUTAN? SON KEZ SORUYORUM.' },
      { who: 'commanderDown', text: 'COK GEC... ESIRLERI ZINDANIN ALTINDAN, KANALIZASYONDAN GOTURDULER...' },
      { who: 'n', text: 'KOMUTANIN ZIRHI SUSTU. ZINDANIN DIBINDEN AKAN SU SESI GELIYORDU.' },
    ],
  },
  after_forest: {
    theme: 'forest', music: 'forest', cast: 'champion',
    lines: [
      { who: 'champion', pose: 'hurt', text: 'ARKAMA... GECTIN. YILLARDIR KIMSE BUNU BASARAMAMISTI.' },
      { who: 'hero', text: 'KALKANIN SAGLAM SAMPIYON. AMA SIRTIN HEP ACIKTI.' },
      { who: 'champion', pose: 'hurt', text: 'ONURLU BIR DOVUSTU. SANA BORCUM BU: ESIRLER ZIRHLI TRENDE.' },
      { who: 'champion', pose: 'hurt', text: 'TREN SAFAKTA FABRIKAYA KALKIYOR. KOS!' },
    ],
  },
  after_citadel: {
    theme: 'imperial_citadel', music: 'citadel', cast: 'emperorDown',
    lines: [
      { who: 'emperorDown', text: 'BEN... IMPARATORUM... DIZ COKMEZ...' },
      { who: 'emperorDown', text: 'APTAL KOYLU. BEN SADECE BIR KAPIYDIM. OMEGA COKTAN UYANDI!' },
      { who: 'hero', pose: 'guard', text: 'O ZAMAN SIRADAKI KAPIYI DA KIRARIM.' },
      { who: 'hasan', pose: 'cheer', text: '{HERO}! KALENIN ZINDANLARI BOSALDI, HERKES KURTULDU!' },
      { who: 'ayse', pose: 'wave', text: 'KOYE DONUYORUZ EVLADIM. AMA YOLUN ACIK OLSUN, SENI BEKLEYECEGIZ.' },
      { who: 'n', text: 'AMA IMPARATORUN SON SOZLERI KULAKLARDA CINLIYORDU...' },
    ],
  },
  after_neoncity: {
    theme: 'neon_city', music: 'neoncity', cast: 'shadowDown',
    lines: [
      { who: 'shadowDown', text: 'BEDENIM... DAGILIYOR. OMEGA BANA BIR OMUR VAAT ETMISTI.' },
      { who: 'hero', text: 'NEDEN BANA SAVASTIN?' },
      { who: 'shadowDown', text: 'O BENI DE ZINCIRLEDI. AL SU KOORDINATI: VOLKANIK MADEN. ORADA BESLENIYOR.' },
      { who: 'shadowDown', text: 'BITIR ONU, {HERO}... BENIM YAPAMADIGIMI YAP.' },
    ],
  },

  // ---------------- FINAL (Omega Çekirdek sonrası) ----------------
  ending: {
    theme: 'village', music: 'title', title: 'SON',
    lines: [
      { who: 'n', text: 'OMEGA CEKIRDEGI SONDU. KRISTALLER ISIKLARINI VADIYE GERI VERDI.' },
      { who: 'milo', pose: 'wave', text: '{HERO}! KOYLULER EVE DONDU... HERKES SENI BEKLIYOR!' },
      { who: 'hero', text: {
        rook: 'BANDANAMI ASIYORUM... SIMDILIK.',
        kira: 'GOLGELER YINE SESSIZ. TAM SEVDIGIM GIBI.',
        titan: 'ZIRHI CIKARMA VAKTI. AMA HEP YAKINIMDA DURACAK.',
      } },
      { who: 'hasan', pose: 'cheer', text: 'TARLALAR YENIDEN YESERIYOR! HASAT SENIN SEREFINE, {HERO}!' },
      { who: 'ayse', pose: 'wave', text: 'KOYUN BUTUN KAPILARI SANA ACIK EVLADIM. HER AKSAM SOFRAMIZDASIN.' },
      { who: 'osman', text: 'YETMIS YILDIR BU VADIDEYIM. BOYLE BIR KAHRAMAN GORMEDIM.' },
      { who: 'milo', text: 'VE SOZ VERDIGIM GIBI... BEDAVA TAVUK!' },
      { who: 'n', text: 'PIKSEL VADISINDE HUZUR YENIDEN DOGDU. SON... YA DA?' },
    ],
  },

  // ---------------- KABUS kampanyası finali ----------------
  nightmare_end: {
    theme: 'omega_reactor', music: 'omega', title: 'KABUS', cast: 'omega',
    lines: [
      { who: 'n', text: 'KABUS KAMPANYASI BITTI. OMEGA CEKIRDEGIN SON YANKISI DE SUSTU.' },
      { who: 'omega', text: 'SENI... DAHA SERT BIR KABUSTA DENEDIM. YINE DE AYAKTA KALDIN.' },
      { who: 'hero', text: 'HER KABUSUN BIR SABAHI VAR. BU SABAH BENIM.' },
      { who: 'n', text: 'PIKSEL VADISI ARTIK GERCEKTEN GUVENDE. KABUS FETHEDILDI!' },
    ],
  },
});

export function hasStory(id) {
  return Object.prototype.hasOwnProperty.call(STORY, id);
}
