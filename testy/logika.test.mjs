import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logika.js';

const D = '2026-12-26';
const zDaniami = (...opisy) => { const s = L.pustyStan(); opisy.forEach((o, i) => L.dodajDanie(s, D, o, `1${i}:00`)); return s; };
const odp = (srodek, data = D) => `DZIEŃ | ${data}\n${srodek}`;

test('daty: zwykły kalendarz, także na przełomie roku', () => {
  assert.equal(L.poprzedni('2027-01-01'), '2026-12-31');
  assert.equal(L.dataZ(new Date(2026, 11, 26, 0, 1)), D);
  assert.ok(!L.poprawnaData('2026-02-30'));
});

test('BMI i progi', () => {
  const b = (waga, wzrost, wiek = 30) => L.bmi({ waga, wzrost, wiek });
  assert.deepEqual(b(80, 180), { wynik: 24.7, kategoria: 'norma' });
  assert.equal(b(18.4, 100).kategoria, 'niedowaga');
  assert.equal(b(18.5, 100).kategoria, 'norma');
  assert.equal(b(24.94, 100).kategoria, 'norma');
  assert.equal(b(24.96, 100).kategoria, 'nadwaga'); // wyświetla się 25,0
  assert.equal(b(30, 100).kategoria, 'otyłość');
  assert.equal(b(60, 170, 15).kategoria, null);
  assert.equal(b(80, 180, null).kategoria, 'norma');
  assert.equal(b(null, 180), null);
});

test('pomiary: przecinek, metry, błędy', () => {
  assert.equal(L.pomiar('waga', '80,5'), 80.5);
  assert.equal(L.pomiar('wzrost', '1,82'), 182);
  assert.equal(L.pomiar('wiek', ''), null);
  for (const [p, t] of [['waga', 'abc'], ['waga', '5'], ['wiek', '20,5'], ['wzrost', '900']]) assert.ok(Number.isNaN(L.pomiar(p, t)), `${p} ${t}`);
});

test('numer dania nie wraca po usunięciu', () => {
  const s = zDaniami('a', 'b');
  s.dni[D].dania.pop();
  assert.equal(L.dodajDanie(s, D, 'c', '15:00').nr, 3);
});

test('tekst dla Claude: sen tylko gdy wpisany, opis w jednej linii', () => {
  const s = zDaniami('2 jajka\nchleb');
  let t = L.tekstDlaClaude(D, s.dni[D]);
  assert.ok(t.includes('1. (10:00) 2 jajka chleb') && !t.includes('Wstałem'));
  s.dni[D].wstal = '07:10';
  t = L.tekstDlaClaude(D, s.dni[D]);
  assert.ok(t.includes('Wstałem o: 07:10') && !t.includes('Poszedłem'));
});

test('poprawna odpowiedź zapisuje kalorie, ocenę i opinię', () => {
  const s = zDaniami('a', 'b');
  const w = L.czytajOdpowiedz(odp('1 | 450\n2 | 780\nSUMA | 1230\nOCENA | dobre\nOPINIA | Dużo białka.'));
  assert.deepEqual(L.podgladOdpowiedzi(s, w).uwagi, []);
  L.zapiszOdpowiedz(s, w);
  const d = s.dni[D];
  assert.equal(L.suma(d), 1230);
  assert.equal(L.doPoliczenia(d), 0);
  assert.deepEqual([d.ocena, d.opinia], ['dobre', 'Dużo białka.']);
});

test('zaśmiecona odpowiedź i różne zapisy liczb', () => {
  const w = L.czytajOdpowiedz(`Jasne! Dzień był niezły.\n\`\`\`\n**dzien** | ${D}\n1 | ok. 1 250 kcal\n| 2 | 400–500 kcal |\n3 | jajecznica z 3 jaj | ~320,4 kcal (3 jajka)\n4 | 1.100\n5 | 0\nSuma: 3 121\nOcena: Bardzo dobre!\nopinia | Tak: super | naprawdę\n\`\`\`\nDaj znać!`);
  assert.deepEqual(w.kcal, { 1: 1250, 2: 450, 3: 320, 4: 1100, 5: 0 });
  assert.equal(w.suma, 3121);
  assert.equal(w.ocena, 'bardzo dobre');
  assert.equal(w.opinia, 'Tak: super | naprawdę');
});

test('oceny', () => {
  const o = (t) => L.czytajOdpowiedz(odp(`1 | 1\nOCENA | ${t}`)).ocena;
  assert.deepEqual(['nie dobre', 'niedobre', 'negatywne', 'bardzo złe', 'Neutralne', 'dobry', 'hmm'].map(o),
    ['niedobre', 'niedobre', 'niedobre', 'bardzo złe', 'neutralne', 'dobre', '']);
});

test('błędne wklejenia dają komunikat', () => {
  const s = zDaniami('a');
  const pyt = L.tekstDlaClaude(D, s.dni[D]);
  assert.match(L.czytajOdpowiedz('').blad, /pusty/);
  assert.match(L.czytajOdpowiedz('cokolwiek').blad, /DZIEŃ/);
  assert.match(L.czytajOdpowiedz('DZIEŃ | jutro\n1 | 5').blad, /daty/);
  assert.match(L.czytajOdpowiedz(pyt).blad, /Twój tekst/);
  assert.match(L.czytajOdpowiedz(odp('1 | brak danych')).blad, /kalorii/);
  assert.match(L.podgladOdpowiedzi(s, L.czytajOdpowiedz(odp('1 | 5', '2026-12-20'))).blad, /2026-12-20/);
  assert.equal(L.czytajOdpowiedz(`${pyt}\n\n${odp('1 | 300')}`).kcal[1], 300); // skopiowana cała rozmowa
});

test('niepełna odpowiedź, obce numery i zła suma to uwagi', () => {
  const s = zDaniami('a', 'b');
  const w = L.czytajOdpowiedz(odp('1 | 100\n9 | 50\nSUMA | 999'));
  assert.equal(L.podgladOdpowiedzi(s, w).uwagi.length, 5);
  L.zapiszOdpowiedz(s, w);
  assert.equal(L.stanDania(s.dni[D].dania[1]), 'niepoliczone');
});

test('danie zmienione po skopiowaniu jest do przeliczenia', () => {
  const s = zDaniami('a'), d = s.dni[D];
  L.oznaczSkopiowane(d);
  d.dania[0].opis = 'a i ciasto';
  L.zapiszOdpowiedz(s, L.czytajOdpowiedz(odp('1 | 100')));
  assert.equal(L.stanDania(d.dania[0]), 'do przeliczenia');
  L.oznaczSkopiowane(d);
  L.zapiszOdpowiedz(s, L.czytajOdpowiedz(odp('1 | 400')));
  assert.equal(L.stanDania(d.dania[0]), 'policzone');
});

test('przypomnienie o śnie', () => {
  const s = L.pustyStan();
  assert.ok(!L.brakujeSnu(s, '2026-12-27')); // pierwszy dzień używania
  L.dodajDanie(s, D, 'a', '10:00');
  assert.ok(!L.brakujeSnu(s, D));
  assert.ok(L.brakujeSnu(s, '2026-12-27'));
  Object.assign(s.dni[D], { wstal: '07:00', spac: '00:40' });
  assert.ok(!L.brakujeSnu(s, '2026-12-27'));
  Object.assign(s.dni[D], { spac: '', senPominiety: true });
  assert.ok(!L.brakujeSnu(s, '2026-12-27'));
});

test('kopia: tam i z powrotem, uszkodzona odrzucona', () => {
  const s = zDaniami('a', 'b');
  s.ja = { waga: 80, wzrost: 180, wiek: null };
  assert.deepEqual(L.zKopii(L.doKopii(s)), s);
  const zle = (f) => { const k = structuredClone(s); f(k); assert.throws(() => L.zKopii(L.doKopii(k))); };
  zle((k) => { k.dni[D].dania[0].kcal = '<b>'; });
  zle((k) => { k.dni[D].nastepnyNr = 1; });
  zle((k) => { k.dni['2026-13-01'] = L.pustyDzien(); });
  zle((k) => { k.ja.waga = 'x'; });
  zle((k) => { k.wersja = 2; });
  assert.throws(() => L.zKopii('{}'));
  assert.throws(() => L.zKopii('nie json'));
});
