// Czysta logika, bez ekranu i bazy, dzięki czemu da się ją testować w Node.
export const WERSJA_DANYCH = 1;
export const OCENY = ['bardzo dobre', 'dobre', 'neutralne', 'niedobre', 'bardzo złe'];
const MAX_KCAL = 20000;

export const pustyStan = () => ({ wersja: WERSJA_DANYCH, dni: {}, ja: { waga: null, wzrost: null, wiek: null }, szkic: '', ostatniaKopia: 0 });
export const pustyDzien = () => ({ wstal: '', spac: '', senPominiety: false, nastepnyNr: 1, dania: [], ocena: '', opinia: '' });

/* ---------- daty ---------- */
const dwa = (n) => String(n).padStart(2, '0');
export const dataZ = (d) => `${d.getFullYear()}-${dwa(d.getMonth() + 1)}-${dwa(d.getDate())}`;
export const godzinaZ = (d) => `${dwa(d.getHours())}:${dwa(d.getMinutes())}`;
export const naDate = (id) => { const [r, m, d] = id.split('-').map(Number); return new Date(r, m - 1, d); };
export const poprzedni = (id) => { const d = naDate(id); d.setDate(d.getDate() - 1); return dataZ(d); };
export const poprawnaData = (id) => /^\d{4}-\d\d-\d\d$/.test(id) && dataZ(naDate(id)) === id;
export const poprawnaGodzina = (g) => /^([01]\d|2[0-3]):[0-5]\d$/.test(g);

/* ---------- dni i dania ---------- */
// Dzień powstaje dopiero przy zapisie, samo oglądanie niczego nie tworzy.
export const dzien = (stan, id) => stan.dni[id] || pustyDzien();
export const dzienDoZapisu = (stan, id) => (stan.dni[id] ||= pustyDzien());
export const jestPusty = (d) => !d.dania.length && !d.wstal && !d.spac;
export const poKolei = (d) => [...d.dania].sort((a, b) => a.godz.localeCompare(b.godz) || a.nr - b.nr);

// Numer nigdy nie wraca, więc odpowiedź Claude nie trafi do innego dania.
export function dodajDanie(stan, id, opis, godz) {
  const d = dzienDoZapisu(stan, id);
  const danie = { nr: d.nastepnyNr++, godz, opis: opis.trim(), kcal: null, opisSkopiowany: null, opisPoliczony: null };
  d.dania.push(danie);
  return danie;
}

export const stanDania = (d) => (d.kcal === null ? 'niepoliczone' : d.opisPoliczony === d.opis ? 'policzone' : 'do przeliczenia');
export const suma = (d) => d.dania.reduce((s, x) => s + (x.kcal || 0), 0);
export const doPoliczenia = (d) => d.dania.filter((x) => stanDania(x) !== 'policzone').length;

// Przypominamy o śnie tylko komuś, kto wczoraj (lub wcześniej) już używał aplikacji.
export function brakujeSnu(stan, dzis) {
  const wczoraj = poprzedni(dzis), d = dzien(stan, wczoraj);
  return !d.senPominiety && !(d.wstal && d.spac) && Object.entries(stan.dni).some(([id, x]) => id <= wczoraj && !jestPusty(x));
}

/* ---------- BMI ---------- */
export const liczba = (t) => { const s = String(t).trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN; };
const ZAKRESY = { waga: [20, 400], wzrost: [80, 250], wiek: [1, 120] };
// Zwraca liczbę, null dla pustego pola albo NaN dla błędnej wartości.
export function pomiar(pole, tekst) {
  if (!String(tekst).trim()) return null;
  let n = liczba(tekst);
  if (pole === 'wzrost' && n < 3) n = Math.round(n * 100); // ktoś wpisał metry
  if (pole === 'wiek' && !Number.isInteger(n)) return NaN;
  const [od, dokad] = ZAKRESY[pole];
  return n >= od && n <= dokad ? n : NaN;
}
export function bmi({ waga, wzrost, wiek }) {
  if (!waga || !wzrost) return null;
  const wynik = Math.round((waga / (wzrost / 100) ** 2) * 10) / 10;
  if (wiek && wiek < 18) return { wynik, kategoria: null };
  return { wynik, kategoria: wynik < 18.5 ? 'niedowaga' : wynik < 25 ? 'norma' : wynik < 30 ? 'nadwaga' : 'otyłość' };
}

/* ---------- tekst dla Claude ---------- */
const POCZATEK = 'Policz kalorie tego, co zjadłem';
const jednaLinia = (t) => t.replace(/\s+/g, ' ').trim();

export function tekstDlaClaude(id, d) {
  const dania = poKolei(d);
  const sen = [d.wstal && `Wstałem o: ${d.wstal}`, d.spac && `Poszedłem spać o: ${d.spac}`].filter(Boolean);
  return `${POCZATEK} dnia ${id}. Oszacuj każde danie osobno. Gdy nie podałem ilości, przyjmij typową porcję.

${sen.length ? `${sen.join('\n')}\n\n` : ''}Dania:
${dania.map((x) => `${x.nr}. (${x.godz}) ${jednaLinia(x.opis)}`).join('\n')}

Na końcu odpowiedzi podaj wynik w jednym bloku kodu, dokładnie w tym układzie. Zachowaj datę i numery dań, a w miejsce [kcal] wpisz jedną liczbę:

\`\`\`
DZIEŃ | ${id}
${dania.map((x) => `${x.nr} | [kcal]`).join('\n')}
SUMA | [kcal]
OCENA | [jedno z: ${OCENY.join(', ')}]
OPINIA | [jedno zdanie o tym, jak jadłem tego dnia]
\`\`\``;
}
export const oznaczSkopiowane = (d) => d.dania.forEach((x) => { x.opisSkopiowany = x.opis; });

/* ---------- odpowiedź Claude ---------- */
const bezOgonkow = (t) => t.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const N = String.raw`(\d{1,3}(?:[ .,\u00a0\u202f]\d{3})+(?!\d)|\d+(?:[.,]\d+)?)`;
const ZAKRES = new RegExp(String.raw`${N}\s*(?:kcal)?\s*(?:[-–—]|do)\s*${N}`, 'i');
const LICZBA = new RegExp(N);
const naLiczbe = (t) => Number(/^\d{1,3}([ .,\u00a0\u202f]\d{3})+$/.test(t) ? t.replace(/\D/g, '') : t.replace(',', '.'));

function kcalZ(tekst) {
  const t = tekst.replace(/\([^)]*\)/g, ' ');
  const z = t.match(ZAKRES), l = t.match(LICZBA);
  const n = z ? (naLiczbe(z[1]) + naLiczbe(z[2])) / 2 : l ? naLiczbe(l[1]) : NaN;
  return n <= MAX_KCAL ? Math.round(n) : null;
}
function ocenaZ(tekst) {
  const t = bezOgonkow(tekst);
  if (t.includes('[')) return '';
  if (/bardzo (zl|niedobr)/.test(t)) return 'bardzo złe';
  if (/bardzo dobr/.test(t)) return 'bardzo dobre';
  if (/nie ?dobr|\bzl|negatyw/.test(t)) return 'niedobre';
  if (/neutral/.test(t)) return 'neutralne';
  return /dobr|pozytyw/.test(t) ? 'dobre' : '';
}

// Zwraca { blad } albo { id, kcal: {nr: kcal}, suma, ocena, opinia }.
export function czytajOdpowiedz(tekst) {
  const linie = tekst.split(/\r?\n/).map((l) => l.replace(/[*`]/g, '').replace(/^[\s|>]+|[\s|]+$/g, ''));
  // Bierzemy ostatni blok, bo ktoś mógł skopiować całą rozmowę razem z pytaniem.
  const start = linie.findLastIndex((l) => /^dzien\s*[|:]/.test(bezOgonkow(l)));
  if (start < 0) return { blad: tekst.trim() ? 'Nie widzę linii „DZIEŃ | data”. Skopiuj z odpowiedzi Claude cały blok z wynikiem.' : 'Schowek jest pusty. Skopiuj najpierw odpowiedź Claude.' };
  const id = linie[start].match(/\d{4}-\d\d-\d\d/)?.[0];
  if (!id || !poprawnaData(id)) return { blad: 'W linii „DZIEŃ” brakuje poprawnej daty, na przykład 2026-12-26.' };

  const w = { id, kcal: {}, suma: null, ocena: '', opinia: '' };
  for (const linia of linie.slice(start + 1)) {
    const danie = linia.match(/^(\d+)\.?\s*\|(.*)$/);
    if (danie) {
      const pole = danie[2].split('|').findLast((p) => /\d/.test(p));
      const n = pole === undefined ? null : kcalZ(pole);
      if (n !== null) w.kcal[Number(danie[1])] = n;
      continue;
    }
    const [, klucz, reszta] = linia.match(/^(\p{L}+)\s*[|:]\s*(.*)$/u) || [];
    if (!klucz) continue;
    const k = bezOgonkow(klucz);
    if (k === 'suma') w.suma = kcalZ(reszta);
    else if (k === 'ocena') w.ocena = ocenaZ(reszta);
    else if (k === 'opinia' && !reszta.startsWith('[')) w.opinia = reszta.slice(0, 500);
  }
  if (!Object.keys(w.kcal).length) {
    return { blad: tekst.includes(POCZATEK) ? 'To jest Twój tekst dla Claude, a nie jego odpowiedź. Wyślij go do Claude i skopiuj to, co odpisze.'
      : 'Nie widzę kalorii przy daniach. Linie powinny wyglądać tak: „1 | 450”.' };
  }
  return w;
}

// Co się stanie po zapisie: wiersze do podglądu i uwagi. Niczego nie zmienia.
export function podgladOdpowiedzi(stan, w) {
  const d = stan.dni[w.id];
  const wiersze = d ? poKolei(d).filter((x) => x.nr in w.kcal).map((x) => ({ nr: x.nr, opis: x.opis, kcal: w.kcal[x.nr] })) : [];
  if (!wiersze.length) return { blad: `Odpowiedź dotyczy dnia ${w.id}, ale nie pasuje do żadnego zapisanego wtedy dania.` };
  const uwagi = [];
  const bez = d.dania.filter((x) => !(x.nr in w.kcal)).length;
  if (bez) uwagi.push(`Dania bez kalorii w odpowiedzi: ${bez}. Zostaną bez zmian.`);
  const obce = Object.keys(w.kcal).filter((nr) => !d.dania.some((x) => x.nr === Number(nr))).length;
  if (obce) uwagi.push(`Pominięte wyniki dań, których już nie ma: ${obce}.`);
  const razem = Object.values(w.kcal).reduce((a, b) => a + b, 0);
  if (w.suma !== null && Math.abs(w.suma - razem) > 1) uwagi.push(`Claude podał sumę ${w.suma} kcal, a z dań wychodzi ${razem} kcal. Aplikacja liczy z dań.`);
  if (!w.ocena) uwagi.push('W odpowiedzi nie ma oceny dnia.');
  if (!w.opinia) uwagi.push('W odpowiedzi nie ma opinii.');
  return { wiersze, uwagi };
}

export function zapiszOdpowiedz(stan, w) {
  const d = stan.dni[w.id];
  for (const x of d.dania) {
    if (!(x.nr in w.kcal)) continue;
    x.kcal = w.kcal[x.nr];
    x.opisPoliczony = x.opisSkopiowany ?? x.opis;
  }
  if (w.ocena) d.ocena = w.ocena;
  if (w.opinia) d.opinia = w.opinia;
}

/* ---------- kopia zapasowa ---------- */
export const doKopii = (stan) => JSON.stringify({ aplikacja: 'dziennik-jedzenia', stan }, null, 1);

export function zKopii(tekst) {
  let k;
  try { k = JSON.parse(tekst); } catch { throw new Error('Ten plik nie jest kopią danych.'); }
  if (k?.aplikacja !== 'dziennik-jedzenia' || !k.stan) throw new Error('To nie jest kopia z tej aplikacji.');
  const s = k.stan;
  if (s.wersja > WERSJA_DANYCH) throw new Error('Kopia pochodzi z nowszej wersji aplikacji.');
  const obiekt = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
  const tekstLubNic = (t) => t === null || typeof t === 'string';
  const godz = (g) => g === '' || (typeof g === 'string' && poprawnaGodzina(g));
  const danieOk = (x) => obiekt(x) && Number.isInteger(x.nr) && x.nr > 0 && typeof x.godz === 'string' && poprawnaGodzina(x.godz)
    && typeof x.opis === 'string' && (x.kcal === null || (Number.isFinite(x.kcal) && x.kcal >= 0)) && tekstLubNic(x.opisSkopiowany) && tekstLubNic(x.opisPoliczony);
  const dzienOk = ([id, d]) => poprawnaData(id) && obiekt(d) && godz(d.wstal) && godz(d.spac) && Array.isArray(d.dania) && d.dania.every(danieOk)
    && new Set(d.dania.map((x) => x.nr)).size === d.dania.length && Number.isInteger(d.nastepnyNr) && d.dania.every((x) => x.nr < d.nastepnyNr)
    && (d.ocena === '' || OCENY.includes(d.ocena)) && typeof d.opinia === 'string';
  const jaOk = obiekt(s.ja) && ['waga', 'wzrost', 'wiek'].every((p) => s.ja[p] === null || (typeof s.ja[p] === 'number' && !Number.isNaN(pomiar(p, s.ja[p]))));
  if (s.wersja !== WERSJA_DANYCH || !obiekt(s.dni) || !Object.entries(s.dni).every(dzienOk) || !jaOk) throw new Error('Kopia jest uszkodzona. Niczego nie zmieniłem.');
  return { ...pustyStan(), dni: s.dni, ja: s.ja, szkic: typeof s.szkic === 'string' ? s.szkic : '', ostatniaKopia: Number(s.ostatniaKopia) || 0 };
}
