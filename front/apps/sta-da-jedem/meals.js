/* JELOVNIK: ovde menjaj ponuđena jela. Format: [naziv, emoji, 1 ako je bez mesa, 1 ako je posno] */
export const MEALS = {
  dorucak: { label: "Doručak", items: [
    ["Kajgana","🍳",1,0],["Burek","🥐",0,0],["Pita sa sirom","🥧",1,0],["Ovsena kaša","🥣",1,0],
    ["Prženice","🍞",1,0],["Sendvič","🥪",0,0],["Jogurt i voće","🍓",1,0],["Proja sa sirom","🌽",1,0],
    ["Viršle","🌭",0,0],["Tost s avokadom","🥑",1,1],["Uštipci","🍩",1,0],["Hleb i ajvar","🫓",1,1],["Voće i orasi","🍎",1,1]] },
  rucak: { label: "Ručak", items: [
    ["Ćevapi","🍢",0,0],["Pasta pesto","🍝",1,0],["Sarma","🥬",0,0],["Pica margarita","🍕",1,0],
    ["Gulaš","🍲",0,0],["Falafel","🧆",1,1],["Pljeskavica","🍔",0,0],["Rižoto s pečurkama","🍄",1,0],
    ["Pasulj","🫘",0,0],["Suši","🍣",0,1],["Karađorđeva","🥩",0,0],["Pohovani kačkavalj","🧀",1,0],
    ["Giros","🥙",0,0],["Piletina sa žara","🍗",0,0],["Prebranac","🫘",1,1],["Oslić s krompirom","🐟",0,1]] },
  vecera: { label: "Večera", items: [
    ["Šopska salata","🥗",1,0],["Tortilja","🌯",0,0],["Omlet","🍳",1,0],["Ramen","🍜",0,0],
    ["Krem supa","🥣",1,0],["Burger","🍔",0,0],["Pasta arabijata","🍝",1,1],["Suši","🍣",0,1],
    ["Pečeni krompir","🥔",1,1],["Sendvič","🥪",0,0],["Pica margarita","🍕",1,0],["Sir i pršuta","🧀",0,0]] },
  slatko: { label: "Slatko", items: [
    ["Palačinke","🥞",1,0],["Sladoled","🍨",1,0],["Krofne","🍩",1,0],["Baklava","🍯",1,0],
    ["Čoko torta","🍰",1,0],["Vafli","🧇",1,0],["Voćna salata","🍓",1,1],["Keks i mleko","🍪",1,0],
    ["Tulumbe","🍮",1,0],["Štrudla","🥮",1,0],["Pečene jabuke","🍎",1,1],["Posni kolač","🍰",1,1]] },
  zdravo: { row: "vrsta", label: "Zdrava hrana", icon: "🥗", items: [
    ["Piletina i pirinač","🍗",0,0],["Čorba od sočiva","🍲",1,1],["Losos s povrćem","🐟",0,1],["Omlet sa spanaćem","🍳",1,0],
    ["Ćuretina i batat","🍠",0,0],["Kinoa s povrćem","🥙",1,1],["Salata s tunjevinom","🥗",0,1],["Tofu s povrćem","🥢",1,1],
    ["Junetina i brokoli","🥦",0,0],["Humus i povrće","🥕",1,1],["Pastrmka i blitva","🐠",0,1],["Jogurt, voće i orasi","🥣",1,0]] },
  brza: { row: "vrsta", label: "Brza hrana", icon: "🍟", items: [
    ["Burger","🍔",0,0],["Pica","🍕",0,0],["Giros","🥙",0,0],["Pomfrit","🍟",1,1],["Hot dog","🌭",0,0],["Falafel","🧆",1,1],
    ["Pileći nagetsi","🍗",0,0],["Vege burger","🥬",1,0],["Kebab","🥙",0,0],["Pica margarita","🍕",1,0],
    ["Tortilja s piletinom","🌯",0,0],["Sendvič","🥪",0,0],["Posna pica","🍕",1,1]] },
  domaca: { row: "vrsta", label: "Domaća", icon: "🍲", items: [
    ["Sarma","🥬",0,0],["Prebranac","🫘",1,1],["Gulaš","🍲",0,0],["Gibanica","🥧",1,0],["Punjene paprike","🫑",0,0],
    ["Đuveč s povrćem","🍅",1,1],["Musaka","🥘",0,0],["Karađorđeva","🥩",0,0],["Pasulj","🫘",0,0],
    ["Ćufte u paradajzu","🧆",0,0],["Pileći paprikaš","🍗",0,0],["Teleća čorba","🥣",0,0],["Posna sarma","🥬",1,1]] },
  rostilj: { row: "vrsta", label: "Roštilj", icon: "🔥", items: [
    ["Ćevapi","🍢",0,0],["Povrće na žaru","🫑",1,1],["Pljeskavica","🍔",0,0],["Vešalica","🥩",0,0],["Grilovani sir","🧀",1,0],
    ["Ražnjići","🍡",0,0],["Kobasica","🌭",0,0],["Pečurke na žaru","🍄",1,1],["Pileći file","🍗",0,0],
    ["Mešano meso","🍖",0,0],["Punjena pljeskavica","🍔",0,0],["Skuša na žaru","🐟",0,1]] },
  italijanska: { row: "vrsta", label: "Italijanska", icon: "🍝", items: [
    ["Pica margarita","🍕",1,0],["Karbonara","🍝",0,0],["Rižoto s pečurkama","🍄",1,0],["Lazanje","🫕",0,0],
    ["Pasta pesto","🌿",1,0],["Bolonjeze","🍝",0,0],["Njoki sa sirom","🧀",1,0],["Pica kapričoza","🍕",0,0],
    ["Kapreze salata","🍅",1,0],["Brusketi","🥖",1,1],["Minestrone","🥣",1,1],["Tiramisu","🍰",1,0],["Pasta s tunjevinom","🍝",0,1]] },
  meksicka: { row: "vrsta", label: "Meksička", icon: "🌮", items: [
    ["Takosi","🌮",0,0],["Kesadilja sa sirom","🧀",1,0],["Burito","🌯",0,0],["Načosi sa sirom","🌽",1,0],
    ["Fahitas s piletinom","🍗",0,0],["Gvakamole i čips","🥑",1,1],["Enčilade","🫔",0,0],["Vege burito","🫘",1,0],
    ["Čili kon karne","🌶️",0,0],["Tamales","🫔",0,0],["Meksička supa","🥣",0,0],["Posni burito","🫘",1,1]] },
  americka: { row: "vrsta", label: "Američka", icon: "🍔", items: [
    ["Čizburger","🍔",0,0],["Makaroni sa sirom","🧀",1,0],["BBQ rebarca","🍖",0,0],["Hot dog","🌭",0,0],
    ["Američke palačinke","🥞",1,0],["Pohovana piletina","🍗",0,0],["Stek i pomfrit","🥩",0,0],["Pomfrit sa čedarom","🍟",1,0],
    ["Pileća krilca","🐔",0,0],["Klub sendvič","🥪",0,0],["Brauni","🍫",1,0],["Cezar salata","🥗",0,0],["Riba i pomfrit","🐟",0,1],["Pomfrit","🍟",1,1]] },
  azijska: { row: "vrsta", label: "Azijska", icon: "🥢", items: [
    ["Suši","🍣",0,1],["Kari s povrćem","🍛",1,1],["Ramen","🍜",0,0],["Vok s povrćem","🥦",1,1],["Pad taj","🥡",0,0],
    ["Prolećne rolnice","🥬",1,1],["Prženi pirinač","🍚",0,0],["Tofu i pirinač","🍱",1,1],["Slatko-kiselo pile","🍗",0,0],
    ["Gjoza knedlice","🥟",0,0],["Pho supa","🍲",0,0],["Bibimbap","🥘",0,0]] },
  grcka: { row: "vrsta", label: "Grčka", icon: "🫒", items: [
    ["Giros","🥙",0,0],["Grčka salata","🥗",1,0],["Suvlaki","🍢",0,0],["Spanakopita","🥬",1,0],["Musaka","🍆",0,0],
    ["Caciki i pita","🫓",1,0],["Pasticio","🫕",0,0],["Feta iz rerne","🧀",1,0],["Lignje na žaru","🦑",0,1],
    ["Punjeni paradajz","🍅",1,1]] },
  moja: { label: "Moja lista", items: [] },
};
/* row: "vrsta" = drugi red dugmadi (vrsta hrane), bez toga je prvi red (obrok) */
export const ROWS = [["obrok", "Po obroku"], ["vrsta", "Po vrsti hrane"]];
export const MAX_SOLO = 20;
export const sameName = (a, b) => a.toLocaleLowerCase("sr") === b.toLocaleLowerCase("sr");

const FLAGS = new Map(Object.values(MEALS).flatMap((m) => m.items.map(([n, , v, p]) => [n, { v, p }])));

/* lista za kategoriju: korisnikova izmenjena ili početna */
export function dishList(id, lists) {
  return lists[id]
    ? lists[id].map((i) => (i.u ? i : { ...i, ...FLAGS.get(i.n) }))
    : MEALS[id].items.map(([n, e, v, p]) => ({ n, e, v, p }));
}
/* jela koja je korisnik sam dodao (u) uvek ostaju */
export const filterDishes = (list, id, veg, posno) => list.filter((i) => i.u
  || ((!(veg && id !== "slatko" && id !== "moja") || i.v) && (!(posno && id !== "moja") || i.p)));
