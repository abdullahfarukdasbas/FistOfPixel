// Kampanya hikayesi: bölümler arası kısa ara sahneler (CutsceneScene oynatır).
//
// Anahtar = girilen bölüm kimliği (village = giriş sahnesi), 'ending' = Omega Çekirdek sonrası final.
// Satır: { who, text, pose? }
//   who  : 'n' (anlatıcı) · 'hero' (seçili karakter) · ACTORS içindeki bir kimlik
//   text : düz metin veya karaktere göre { rook, kira, titan }; {HERO} seçili karakterin adıyla değişir
//   pose : konuşanın o satırdaki pozu (ACTORS[...].poses / kahraman pozları)
// Sahne: { theme, music, cast?, lines }
//   cast : sahne açılırken sağda duran karakter (yoksa ilk konuşan yan karakter girer)
// Yazım: Türkçe karakterler doğru yazılır (Ç Ş Ğ Ö Ü İ); font glifleri gelene dek gfx/textFold.js ASCII'ye katlar.

/** Yan karakterler: sprite öneki, boşta kareleri, isim rengi. */
export const ACTORS = Object.freeze({
  milo: { name: 'TÜCCAR MİLO', color: '#feae34', frames: ['merchant0', 'merchant1'], poses: { wave: ['merchant2', 'merchant0'] } },
  thug: { name: 'HAYDUT', color: '#e43b44', frames: ['thug_idle0', 'thug_idle1'], poses: { attack: ['thug_windup', 'thug_attack'] } },
  gunner: { name: 'NİŞANCI', color: '#e43b44', frames: ['gunner_idle0', 'gunner_idle1'] },
  ninja: { name: 'GÖLGE NİNJA', color: '#8b4bb8', frames: ['ninja_idle0', 'ninja_idle1'] },
  bomber: { name: 'BOMBACI', color: '#f77622', frames: ['bomber_idle0', 'bomber_idle1'], poses: { attack: ['bomber_windup', 'bomber_idle0'] } },
  commander: { name: 'DEMİR KOMUTAN', color: '#ff6b2b', frames: ['boss1_idle0', 'boss1_idle1'], poses: { roar: ['boss1_roar', 'boss1_idle0'] } },
  champion: { name: 'KALKANLI ŞAMPİYON', color: '#feae34', frames: ['champion_idle0', 'champion_idle1'], poses: { hurt: ['champion_hurt', 'champion_hurt'] } },
  emperor: { name: 'SİBER İMPARATOR', color: '#ff4d4d', frames: ['emperor1_idle0', 'emperor1_idle1'],
    poses: { cast: ['emperor1_cast', 'emperor1_idle0'], roar: ['emperor1_roar', 'emperor1_idle1'] } },
  shadow: { name: 'GÖLGE SUİKASTÇI', color: '#ff7aff', frames: ['shadow1_idle0', 'shadow1_idle1'], poses: { clone: ['shadow1_clone', 'shadow1_idle0'] } },
  omega: { name: 'OMEGA ÇEKİRDEK', color: '#c85aff', frames: ['omega1_idle0', 'omega1_idle1'], float: 22, poses: { charge: ['omega1_charge', 'omega1_idle1'] } },
  // F5 boss sonrası sahneler: yenik pozlar
  commanderDown: { name: 'DEMİR KOMUTAN', color: '#ff6b2b', frames: ['boss1_hurt', 'boss1_hurt'] },
  emperorDown: { name: 'SİBER İMPARATOR', color: '#ff4d4d', frames: ['emperor3_hurt', 'emperor3_hurt'] },
  shadowDown: { name: 'GÖLGE SUİKASTÇI', color: '#ff7aff', frames: ['shadow2_hurt', 'shadow2_hurt'] },
  // F5 yan karakterler: köyde kurtarılan köylüler (villagerSprites)
  hasan: { name: 'ÇİFTÇİ HASAN', color: '#9ad04a', frames: ['villager0_idle0', 'villager0_idle1'],
    poses: { wave: ['villager0_wave0', 'villager0_wave1'], cheer: ['villager0_cheer', 'villager0_idle0'] } },
  ayse: { name: 'AYŞE TEYZE', color: '#ff7a6a', frames: ['villager1_idle0', 'villager1_idle1'],
    poses: { wave: ['villager1_wave0', 'villager1_wave1'], cheer: ['villager1_cheer', 'villager1_idle0'] } },
  osman: { name: 'OSMAN DEDE', color: '#d8d4e8', frames: ['villager2_idle0', 'villager2_idle1'],
    poses: { wave: ['villager2_wave0', 'villager2_wave1'], cheer: ['villager2_cheer', 'villager2_idle0'] } },
});

/** Yan karakterlerin oyun içi tipleri (köylü modeli) — Level.addFriend ve kafesler aynı sırayı kullanır. */
export const FRIENDS = Object.freeze({
  hasan: Object.freeze({ type: 0, name: 'HASAN' }),
  ayse: Object.freeze({ type: 1, name: 'AYŞE TEYZE' }),
  osman: Object.freeze({ type: 2, name: 'OSMAN DEDE' }),
});

export const STORY = Object.freeze({
  // ---------------- GIRIS (Bölüm 1 öncesi) ----------------
  village: {
    theme: 'village', music: 'village', cast: 'thug',
    lines: [
      { who: 'n', text: 'PİKSEL VADİSİ... YILLARDIR HUZUR İÇİNDE YAŞAYAN KÜÇÜK BİR KÖY.' },
      { who: 'n', text: 'TA Kİ BİR GECE GÖKYÜZÜNÜ DEMİR LEJYONUN ATEŞİ SARANA DEK.' },
      { who: 'thug', pose: 'attack', text: 'KÖYÜ BOŞALTIN! İMPARATOR PİKSEL KRİSTALLERİNİ İSTİYOR!' },
      { who: 'milo', pose: 'wave', text: '{HERO}! HAYDUTLAR KÖYLÜLERİ KAFESLERE KİLİTLEDİ! UCU DE KÖYDE BİR YERDE.' },
      { who: 'hero', pose: 'guard', text: {
        rook: 'KİMSE BENİM KÖYÜME DOKUNAMAZ. HADİ BAKALIM!',
        kira: 'GÖLGELERDEN ÇIKMA VAKTI. HEPSİ BİRER BİRER DÜŞECEK.',
        titan: 'ZIRHIM HAZIR. ONLARI BİR DUVAR GİBİ DURDURACAĞIM!',
      } },
      { who: 'milo', text: 'KAFESLERİ KIRMADAN KÖY ÇIKIŞI AÇILMAZ. EVLER YANIYOR, ÇATILARI KULLAN!' },
      { who: 'milo', text: 'DÜKKANIM HEMEN ŞURADA. YOL BOYUNCA DA KURACAĞIM. ALTIN TOPLA, GÜÇLEN!' },
      { who: 'n', text: 'HER BÖLÜMDE 3 PİKSEL KRİSTALİ SAKLI. ZOR YOLLARA BAK...' },
    ],
  },

  // ---------------- KISIM 1 ----------------
  castle: {
    theme: 'castle', music: 'castle',
    lines: [
      { who: 'n', text: 'HAYDUTLARIN İZİ, VADİYE TEPEDEN BAKAN ESKİ KALEYE ÇIKIYORDU.' },
      { who: 'milo', text: 'İÇ KAPI KİLİTLİ. ANAHTAR ZİNDANDA, MUHAFIZ ODASINDA OLMALI.' },
      { who: 'milo', text: 'SONRA ŞALTERLE ASMA KÖPRÜYÜ İNDİR. KOMUTAN AVLUNUN ARDINDA!' },
      { who: 'commander', pose: 'roar', text: 'BİR KÖYLÜ MU? KALEMİ TEK BAŞINA Mİ ALACAK? HA HA HA!' },
      { who: 'hero', pose: 'guard', text: 'KÖYLÜLERİ BIRAK, KOMUTAN. YOKSA O ZIRHI PARÇA PARÇA SÖKERİM.' },
    ],
  },
  sewer: {
    theme: 'sewer', music: 'sewer',
    lines: [
      { who: 'n', text: 'DEMİR KOMUTAN DÜŞTÜ... AMA KÖYLÜLER KALEDE DEĞİLDİ.' },
      { who: 'milo', text: 'ZİNDANDAKİ BİR MAHKUM KONUŞTU: ESİRLERİ KANALİZASYONDAN KAÇIRMIŞLAR!' },
      { who: 'hero', text: 'O ZAMAN AŞAĞI İNİYORUZ. KOKUSU DA ÇABASI.' },
      { who: 'milo', text: 'İKİ ESİR HÜCRESİ VAR. BİRİNİ AÇINCA SİFON KAPAĞI DA AÇILIR, EN DİBE İNERSİN.' },
      { who: 'n', text: 'ASİT HAVUZLARINA DİKKAT... BURADA TEK YANLIŞ ADIM, SON ADIMDIR.' },
    ],
  },
  forest: {
    theme: 'forest', music: 'forest',
    lines: [
      { who: 'n', text: 'KANALİZASYONUN ÇIKIŞI, SİSLE KAPLI KADIM BİR ORMANA AÇILIYORDU.' },
      { who: 'gunner', text: 'ŞAMPİYONA HABER VERİN! TAKİPÇİ ORMANA GİRDİ!' },
      { who: 'milo', text: 'İKİ YOL VAR: AĞAÇ TEPELERİ HIZLI AMA KÖPRÜLER ÇÜRÜK. ALT YOL GÜVENLİ AMA UZUN.' },
      { who: 'champion', text: 'KALKANIMI HİÇBİR YUMRUK DELEMEDİ. SENİNKİ DE DELEMEYECEK.' },
      { who: 'hero', pose: 'guard', text: 'ÖNDEN DELEMİYORSAM... ARKANA GEÇERİM.' },
    ],
  },
  train: {
    theme: 'train', music: 'train',
    lines: [
      { who: 'n', text: 'ŞAMPİYONUN SÖZLERİ DOĞRU ÇIKTI: ZIRHLI TREN İSTASYONDAN AYRILMAK ÜZEREYDİ.' },
      { who: 'milo', pose: 'wave', text: 'TREN KALKIYOR! SON VAGONA KADAR İLERLE, LOKOMOTİFTEKİ FRENİ ÇEK!' },
      { who: 'hero', text: 'BİLETİM YOK AMA YUMRUĞUM VAR.' },
      { who: 'n', text: 'ARKA VAGONLARDA PATLAYICI YÜKLÜ... VE FİTİL ÇOKTAN YANIYORDU.' },
    ],
  },
  factory: {
    theme: 'factory', music: 'factory',
    lines: [
      { who: 'n', text: 'ZIRHLI TREN, DUMANLAR İÇİNDEKİ DEMİR FABRİKAYA GİRDİ.' },
      { who: 'milo', text: 'ESİRLERİ BURADA ÇALIŞTIRIYORLAR... PİKSEL KRİSTALLERİNİ İŞLEMEK İÇİN.' },
      { who: 'hero', text: 'KRİSTALLER NE İSE YARIYOR?' },
      { who: 'milo', text: 'BİLMİYORUM. AMA HEPSİ GÖKYÜZÜ KULESİNE TAŞINIYOR.' },
      { who: 'milo', text: 'DÖRT KANATTA DÖRT JENERATÖR VAR. HEPSİNİ PATLAT, FABRİKA DURSUN!' },
      { who: 'n', text: 'HER JENERATÖRLE IŞIKLAR BİRAZ DAHA SÖNECEK... VE MAKİNELER YAVAŞLAYACAK.' },
    ],
  },
  skytower: {
    theme: 'sky_tower', music: 'skytower',
    lines: [
      { who: 'n', text: 'ESİRLER SERBEST KALDI. AMA KRİSTALLER ÇOKTAN YUKARI GÖNDERİLMİŞTİ.' },
      { who: 'milo', text: 'KULE BULUTLARI DELİYOR. İSKELELERİ TIRMAN, RÜZGARA KAPILMA!' },
      { who: 'milo', text: 'ORTADAKİ YUK ASANSÖRÜ ZIRVEYE ÇIKAR. AMA HER KATTA DURUR... SAVUN ONU!' },
      { who: 'ninja', text: 'İMPARATORUN GÖLGELERİ SENİ ZIRVEDE BEKLİYOR.' },
      { who: 'hero', pose: 'punch', text: 'HER BASAMAKTA BİR NİNJA... GÜZEL BİR ISINMA OLUR.' },
    ],
  },
  citadel: {
    theme: 'imperial_citadel', music: 'citadel', cast: 'emperor',
    lines: [
      { who: 'n', text: 'KULENİN TEPESİNDEN, KIZIL GÖK ALTINDAKİ İMPARATORLUK KALESİ GÖRÜNDÜ.' },
      { who: 'emperor', pose: 'cast', text: 'DEMEK KRİSTALLERİMİN PEŞİNDEKİ O İNATÇI KÖYLÜ SENSİN.' },
      { who: 'emperor', pose: 'roar', text: 'OMEGA ÇEKİRDEĞİ UYANDIĞINDA BU DÜNYA BENİM DÜZENİMLE İŞLEYECEK!' },
      { who: 'emperor', text: 'TAHTIMA ULAŞMAK İSTİYORSAN ÜÇ MUHAFIZ SINAVIMI GEÇ. TABII YAŞARSAN.' },
      { who: 'hero', pose: 'guard', text: 'SENİN DÜZENİN ATEŞ VE ZİNCİR. BUGÜN BİTİYOR.' },
      { who: 'milo', text: 'HER SINAVIN SONUNDA BİR MÜHÜR VAR. KIR, KAPI AÇILSIN. SON DÜKKANIM TAHTIN ÖNÜNDE.' },
    ],
  },

  // ---------------- KISIM 2 ----------------
  desert: {
    theme: 'desert', music: 'desert', act: 'KISIM 2',
    lines: [
      { who: 'n', text: 'SİBER İMPARATOR DÜŞTÜ. AMA TAHT ODASINDA ESKİ BİR HARİTA BULUNDU...' },
      { who: 'milo', text: 'HARİTA ÜÇ PARÇAYA YIRTILMIŞ. PARÇALARI BUL, TAPINAĞIN KAPISI AÇILSIN!' },
      { who: 'milo', text: 'DÜKKANIMI VAHAYA KURDUM. KUM FIRTINASI GELİRSE YAKININDA KAL.' },
      { who: 'n', text: 'İMPARATOR SADECE BİR PİYONDU. ASIL EMİRLER ÇOKTAN BAŞKA YERDEN GELİYORDU.' },
      { who: 'bomber', pose: 'attack', text: 'İMPARATOR Mİ? KİMİN UMURUNDA! ARTIK ÇEKİRDEK EMİR VERİYOR!' },
      { who: 'hero', text: 'BİR MAKİNE Mİ? ...O ZAMAN FİŞİNİ ÇEKERİZ.' },
    ],
  },
  harbor: {
    theme: 'harbor', music: 'harbor',
    lines: [
      { who: 'n', text: 'ÇÖLDEKİ İZLER, KRİSTALLERİN GEMİYLE KAÇIRILDIĞI GECE LİMANINA ULAŞIYORDU.' },
      { who: 'milo', text: 'BEŞ KARGO ÇEKİRDEĞİN PARÇALARIYLA DOLU. GEMİ KALKMADAN HEPSİNİ PATLAT!' },
      { who: 'milo', text: 'ZAMAN YOK, DÜKKAN DA YOK. DRONLARA DİKKAT!' },
      { who: 'hero', pose: 'uppercut', text: 'UÇAN TENEKELER... APARKATIM ONLARI BEKLİYOR.' },
    ],
  },
  glacier: {
    theme: 'glacier', music: 'glacier',
    lines: [
      { who: 'n', text: 'SON GEMİ KUZEYE, BUZUL ZIRVESİNDEKİ GİZLİ ÜSSE DOĞRU YOL ALDI.' },
      { who: 'milo', text: 'ZIRVEDEKİ ÜSTE ALARM VAR. ÇALARSA DAĞ ÇÖKER... ÇIĞ GELİRSE ARKANA BAKMADAN KOŞ!' },
      { who: 'hero', text: {
        rook: 'SOĞUK MU? ISINANA KADAR DÖVÜŞÜRÜM.',
        kira: 'SOĞUK BENİ YAVAŞLATMAZ. ONLARI YAVAŞLATIR.',
        titan: 'ZIRHIMIN İÇİ SICAK. ONLARINKİ DEĞİL.',
      } },
    ],
  },
  neoncity: {
    theme: 'neon_city', music: 'neoncity', cast: 'shadow',
    lines: [
      { who: 'n', text: 'BUZUL ÜSSÜNDEKİ SİNYAL, NEON IŞIKLI BİR ŞEHRİN ÇATILARINA UZANIYORDU.' },
      { who: 'shadow', text: 'SENİ KULEDEN BERİ İZLİYORUM, {HERO}.' },
      { who: 'shadow', pose: 'clone', text: 'OMEGA SENİ DURDURMAM İÇİN BANA YENİ BİR BEDEN VERDİ. HATTA İKİ.' },
      { who: 'hero', pose: 'guard', text: 'YENİ BEDEN, ESKİ HATA: KARŞINA BENİ ALMAK.' },
      { who: 'shadow', text: 'YAKALAYABİLİRSEN... ÇATILARDA BEKLİYORUM.' },
      { who: 'milo', text: 'KAMYONETİMLE ŞEHRE GİRDİM. BOSS ÇATISINDAN ÖNCE BENİ BUL!' },
    ],
  },
  volcano: {
    theme: 'volcano', music: 'volcano',
    lines: [
      { who: 'n', text: 'KOORDİNATLAR, ATEŞ SOLUYAN BİR DAĞIN İÇİNDEKİ MADENİ GÖSTERİYORDU.' },
      { who: 'milo', text: 'ÇEKİRDEK ENERJİSİNİ MAGMADAN EMİYOR. ÇIKIŞ ŞAFTIN TEPESİNDE!' },
      { who: 'milo', text: 'VAGONA BİN, RAYLARI GEÇ. ŞAFTA GİRİNCE LAV YÜKSELİR... DURMAK YOK!' },
      { who: 'hero', text: 'SICAK BİR GÜN OLACAK.' },
    ],
  },
  biolab: {
    theme: 'biolab', music: 'biolab',
    lines: [
      { who: 'n', text: 'MADENİN DERİNLİKLERİNDE, CAM KAPSÜLLERLE DOLU BİR LABORATUVAR VARDI.' },
      { who: 'milo', text: 'ASKERLERİ KAPSÜLLERDE ÜRETİYORLAR... CAMLAR KIRILMADAN ACELE ET!' },
      { who: 'n', text: 'BİRDEN IŞIKLAR SÖNDÜ. KARANLIKTA YALNIZCA EL FENERİ KALDI.' },
      { who: 'milo', text: 'ÜÇ GÜÇ ŞALTERİNİ AÇ! HER BİRİ IŞIĞI BİRAZ GERİ GETİRİR.' },
      { who: 'hero', pose: 'jump', text: 'KENDİMİ HAFIF HİSSEDİYORUM. YUMRUKLARIM DEĞİL AMA.' },
    ],
  },
  station: {
    theme: 'space_station', music: 'station',
    lines: [
      { who: 'n', text: 'LABORATUVARIN ROKET RAMPASI TEK BİR YERE GİDİYORDU: YÖRÜNGEDEKİ UZAY İSTASYONU.' },
      { who: 'milo', text: 'KONTROL ODASI KİLİTLİ. İSTASYONUN ETRAFINDAN DOLAŞ, PANELE ULAŞ.' },
      { who: 'milo', text: 'HAVA KİLİDİ AÇILINCA HER ŞEY UZAYA ÇEKİLİR... ZEMİNE TUTUN!' },
      { who: 'milo', text: 'BEN BURADA KALIYORUM {HERO}. O KAPSÜLE SADECE SEN SIĞARSIN.' },
      { who: 'milo', pose: 'wave', text: 'DÖNDÜĞÜNDE SANA BEDAVA TAVUK VAR. SÖZ!' },
      { who: 'hero', text: 'BU SÖZÜ TUTUYORUM, MİLO.' },
    ],
  },
  omega: {
    theme: 'omega_reactor', music: 'omega', cast: 'omega',
    lines: [
      { who: 'n', text: 'İSTASYONUN KALBİNDE, MOR BİR IŞIKLA ATAN OMEGA REAKTÖRÜ UYANIYORDU.' },
      { who: 'omega', text: '...YABANCI TESPİT EDİLDİ. KOD ADI: {HERO}.' },
      { who: 'omega', pose: 'charge', text: 'TÜM KRİSTALLER EMİLDİ. VADI, YENİ DÜZENİN İLK PİKSELİ OLACAK.' },
      { who: 'hero', pose: 'guard', text: 'O VADI BENİM EVİM. VE EVİMDE KURALLARI BEN KOYARIM.' },
      { who: 'n', text: 'REAKTÖR AŞIRI ISINIYOR! SAYAÇ BİTMEDEN ÇEKİRDEĞE İN!' },
    ],
  },

  // ---------------- F5: BOSS SONRASI KISA SAHNELER (anahtar: after_<bölüm>) ----------------
  // LevelScene._showComplete: boss yenilince Bölüm Tamamlandı ekranından önce oynar (kart yok).
  after_castle: {
    theme: 'castle', music: 'castle', cast: 'commanderDown',
    lines: [
      { who: 'commanderDown', text: 'BU... İMKANSIZ. BİR KÖYLÜYE Mİ YENİLDİM?' },
      { who: 'hero', pose: 'guard', text: 'KÖYLÜLER NEREDE, KOMUTAN? SON KEZ SORUYORUM.' },
      { who: 'commanderDown', text: 'ÇOK GEÇ... ESİRLERİ ZİNDANIN ALTINDAN, KANALİZASYONDAN GÖTÜRDÜLER...' },
      { who: 'n', text: 'KOMUTANIN ZIRHI SUSTU. ZİNDANIN DİBİNDEN AKAN SU SESİ GELİYORDU.' },
    ],
  },
  after_forest: {
    theme: 'forest', music: 'forest', cast: 'champion',
    lines: [
      { who: 'champion', pose: 'hurt', text: 'ARKAMA... GEÇTİN. YILLARDIR KİMSE BUNU BAŞARAMAMIŞTI.' },
      { who: 'hero', text: 'KALKANIN SAĞLAM ŞAMPİYON. AMA SIRTIN HEP AÇIKTI.' },
      { who: 'champion', pose: 'hurt', text: 'ONURLU BİR DÖVÜŞTÜ. SANA BORCUM BU: ESİRLER ZIRHLI TRENDE.' },
      { who: 'champion', pose: 'hurt', text: 'TREN ŞAFAKTA FABRİKAYA KALKIYOR. KOŞ!' },
    ],
  },
  after_citadel: {
    theme: 'imperial_citadel', music: 'citadel', cast: 'emperorDown',
    lines: [
      { who: 'emperorDown', text: 'BEN... İMPARATORUM... DİZ ÇÖKMEZ...' },
      { who: 'emperorDown', text: 'APTAL KÖYLÜ. BEN SADECE BİR KAPIYDIM. OMEGA ÇOKTAN UYANDI!' },
      { who: 'hero', pose: 'guard', text: 'O ZAMAN SIRADAKİ KAPIYI DA KIRARIM.' },
      { who: 'hasan', pose: 'cheer', text: '{HERO}! KALENİN ZİNDANLARI BOŞALDI, HERKES KURTULDU!' },
      { who: 'ayse', pose: 'wave', text: 'KÖYE DÖNÜYORUZ EVLADIM. AMA YOLUN AÇIK OLSUN, SENİ BEKLEYECEĞİZ.' },
      { who: 'n', text: 'AMA İMPARATORUN SON SÖZLERİ KULAKLARDA ÇINLIYORDU...' },
    ],
  },
  after_neoncity: {
    theme: 'neon_city', music: 'neoncity', cast: 'shadowDown',
    lines: [
      { who: 'shadowDown', text: 'BEDENİM... DAĞILIYOR. OMEGA BANA BİR ÖMÜR VAAT ETMİŞTİ.' },
      { who: 'hero', text: 'NEDEN BANA SAVAŞTIN?' },
      { who: 'shadowDown', text: 'O BENİ DE ZİNCİRLEDİ. AL ŞU KOORDİNATI: VOLKANİK MADEN. ORADA BESLENİYOR.' },
      { who: 'shadowDown', text: 'BİTİR ONU, {HERO}... BENİM YAPAMADIĞIMI YAP.' },
    ],
  },

  // ---------------- FINAL (Omega Çekirdek sonrası) ----------------
  ending: {
    theme: 'village', music: 'title', title: 'SON',
    lines: [
      { who: 'n', text: 'OMEGA ÇEKİRDEĞİ SÖNDÜ. KRİSTALLER IŞIKLARINI VADİYE GERİ VERDİ.' },
      { who: 'milo', pose: 'wave', text: '{HERO}! KÖYLÜLER EVE DÖNDÜ... HERKES SENİ BEKLİYOR!' },
      { who: 'hero', text: {
        rook: 'BANDANAMI ASIYORUM... ŞİMDİLİK.',
        kira: 'GÖLGELER YİNE SESSİZ. TAM SEVDİĞİM GİBİ.',
        titan: 'ZIRHI ÇIKARMA VAKTI. AMA HEP YAKINIMDA DURACAK.',
      } },
      { who: 'hasan', pose: 'cheer', text: 'TARLALAR YENİDEN YEŞERİYOR! HASAT SENİN ŞEREFİNE, {HERO}!' },
      { who: 'ayse', pose: 'wave', text: 'KÖYÜN BÜTÜN KAPILARI SANA AÇIK EVLADIM. HER AKŞAM SOFRAMIZDASIN.' },
      { who: 'osman', text: 'YETMİŞ YILDIR BU VADİDEYİM. BÖYLE BİR KAHRAMAN GÖRMEDİM.' },
      { who: 'milo', text: 'VE SÖZ VERDİĞİM GİBİ... BEDAVA TAVUK!' },
      { who: 'n', text: 'PİKSEL VADİSİNDE HUZUR YENİDEN DOĞDU. SON... YA DA?' },
    ],
  },

  // ---------------- KABUS kampanyası finali ----------------
  nightmare_end: {
    theme: 'omega_reactor', music: 'omega', title: 'KABUS', cast: 'omega',
    lines: [
      { who: 'n', text: 'KABUS HİKAYESİ BİTTİ. OMEGA ÇEKİRDEĞİN SON YANKISI DE SUSTU.' },
      { who: 'omega', text: 'SENİ... DAHA SERT BİR KABUSTA DENEDİM. YİNE DE AYAKTA KALDIN.' },
      { who: 'hero', text: 'HER KABUSUN BİR SABAHI VAR. BU SABAH BENİM.' },
      { who: 'n', text: 'PİKSEL VADİSİ ARTIK GERÇEKTEN GÜVENDE. KABUS FETHEDİLDİ!' },
    ],
  },
});

export function hasStory(id) {
  return Object.prototype.hasOwnProperty.call(STORY, id);
}
