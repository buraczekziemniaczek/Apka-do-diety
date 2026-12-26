import * as L from './logika.js';
import * as baza from './baza.js';

const $ = (q) => document.querySelector(q);
const ekran = $('#ekran'), okno = $('#okno'), dymek = $('#dymek');
const e = (t) => String(t).replace(/[&<>"']/g, (z) => `&#${z.charCodeAt(0)};`);

let stan;
const dzis = () => L.dataZ(new Date());

/* ---------- dane ---------- */
const kanal = 'BroadcastChannel' in window ? new BroadcastChannel('dieta-dane') : null;
let kolejka = Promise.resolve(), oTrwalosc = false;

function zapisz() {
  const kopia = structuredClone(stan);
  kolejka = kolejka.then(() => baza.zapisz(kopia)).then(() => kanal?.postMessage(1))
    .catch((b) => { console.error(b); powiedz('Nie udało się zapisać danych. Zrób kopię do pliku.'); });
  if (!oTrwalosc) { oTrwalosc = true; navigator.storage?.persist?.(); }
  return kolejka;
}
function zmien(f) { f(stan); zapisz(); rysuj(); }

/* ---------- okno i dymek ---------- */
function otworz(html) {
  okno.innerHTML = html;
  if (!okno.open) okno.showModal();
  okno.scrollTop = 0;
}
const zamknij = () => okno.open && okno.close();
okno.addEventListener('click', (z) => { if (z.target === okno && z.clientY < okno.getBoundingClientRect().top) zamknij(); });

let zegar, dymekOd = 0;
function powiedz(tekst, przycisk, akcja) {
  zamknij();
  dymek.innerHTML = `<span>${e(tekst)}</span>${przycisk ? `<button data-a="${akcja}">${e(przycisk)}</button>` : ''}`;
  dymek.hidden = false; dymekOd = Date.now();
  clearTimeout(zegar);
  if (akcja !== 'aktualizuj') zegar = setTimeout(() => { dymek.hidden = true; }, przycisk ? 9000 : 4000);
}

/* ---------- wspólne kawałki ---------- */
const kcal = (n) => `${Math.round(n).toLocaleString('pl-PL')} kcal`;
const dlugaData = (id) => L.naDate(id).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', ...(id.slice(0, 4) === dzis().slice(0, 4) ? {} : { year: 'numeric' }) });
const ocena = (o) => (o ? `<span class="ocena ${/^(bardzo )?dobre/.test(o) ? 'dobra' : o === 'neutralne' ? '' : 'zla'}">${e(o)}</span>` : '');
const powrot = (t) => `<div class="gora"><button class="kolo" data-a="wstecz" aria-label="Wstecz">‹</button><h1>${e(t)}</h1></div>`;
const polaSnu = (d) => `<div class="rzad"><label>Wstałem o<input type="time" name="wstal" value="${e(d.wstal)}"></label>
  <label>Poszedłem spać o<input type="time" name="spac" value="${e(d.spac)}"></label></div>`;

function wierszDania(id, x) {
  const s = L.stanDania(x);
  return `<li><button class="wiersz" data-a="edytuj" data-x="${id}:${x.nr}"><time>${x.godz}</time><div class="opis">${e(x.opis)}</div>
    ${x.kcal === null ? '<small>niepoliczone</small>' : `<strong>${kcal(x.kcal)}${s === 'policzone' ? '' : `<small>${s}</small>`}</strong>`}</button></li>`;
}

function trescDnia(id) {
  const d = L.dzien(stan, id), zostalo = L.doPoliczenia(d);
  if (!d.dania.length) return '<p class="puste">Nie ma tu jeszcze żadnego dania.</p>';
  const policzony = d.dania.some((x) => x.kcal !== null);
  return `<ul class="lista">${L.poKolei(d).map((x) => wierszDania(id, x)).join('')}</ul>
    <div class="rzad"><button class="niebieski" data-a="kopiuj" data-x="${id}">Kopiuj do Claude</button>
    <button class="niebieski" data-a="wklej">Wklej odpowiedź</button></div>
    ${policzony ? `<div class="karta"><div class="suma">${kcal(L.suma(d))}</div>
      ${zostalo ? `<p class="maly">Dania do policzenia: ${zostalo}. Skopiuj dzień do Claude jeszcze raz.</p>` : ''}
      ${d.ocena ? `<p>${ocena(d.ocena)}</p>` : ''}${d.opinia ? `<p>${e(d.opinia)}</p>` : ''}</div>` : ''}`;
}

/* ---------- ekrany ---------- */
function ekranDzis() {
  const id = dzis(), wczoraj = L.poprzedni(id);
  return `<div class="gora"><h1>${e(dlugaData(id))}</h1></div>
    <form data-f="dodaj" class="stos"><textarea name="opis" id="szkic" rows="2" enterkeyhint="send" aria-label="Co zjadłeś?" placeholder="Co zjadłeś? Np. 2 jajka, 2 kromki chleba z masłem">${e(stan.szkic)}</textarea>
      <button class="zielony">Dodaj</button></form>
    ${L.brakujeSnu(stan, id) ? `<form class="karta" data-f="sen" data-x="${wczoraj}"><h2>Uzupełnij wczoraj</h2>${polaSnu(L.dzien(stan, wczoraj))}
      <div class="rzad" style="margin-top:12px"><button type="button" class="przycisk" data-a="pominSen" data-x="${wczoraj}">Pomiń</button><button class="zielony">Zapisz</button></div></form>` : ''}
    ${trescDnia(id)}`;
}

function ekranDzien(id) {
  if (!L.poprawnaData(id || '') || id > dzis()) return `${powrot('Nie ma takiego dnia')}<p>Wybierz dzień z historii.</p>`;
  return `${powrot(dlugaData(id))}<div class="karta" data-sen="${id}">${polaSnu(L.dzien(stan, id))}</div>
    <button class="zielony" data-a="nowe" data-x="${id}">Dodaj danie</button>${trescDnia(id)}`;
}

function ekranHistoria() {
  const dni = Object.entries(stan.dni).filter(([, d]) => !L.jestPusty(d)).sort(([a], [b]) => b.localeCompare(a));
  return `<h1>Historia</h1>${dni.length ? `<div class="lista">${dni.map(([id, d]) => {
    const zostalo = L.doPoliczenia(d), policzony = d.dania.some((x) => x.kcal !== null);
    return `<a class="wiersz" href="#/dzien/${id}"><div>${e(dlugaData(id))} ${policzony ? ocena(d.ocena) : ''}
      <small>${policzony && d.opinia ? e(d.opinia) : `Dania: ${d.dania.length}`}</small></div>
      ${policzony ? `<strong>${kcal(L.suma(d))}${zostalo ? '<small>niepełne</small>' : ''}</strong>` : '<small>niepoliczone</small>'}</a>`;
  }).join('')}</div>` : '<p class="puste">Tu pojawią się dni, w których coś zapiszesz.</p>'}
    <form class="karta" data-f="innyDzien"><h2>Uzupełnij inny dzień</h2><div class="rzad"><input type="date" name="data" max="${dzis()}" required aria-label="Data"><button class="przycisk">Otwórz</button></div></form>`;
}

const POLA_JA = [['waga', 'Waga (kg)', 'decimal'], ['wzrost', 'Wzrost (cm)', 'decimal'], ['wiek', 'Wiek (lata)', 'numeric']];
function wynikBmi() {
  const b = L.bmi(stan.ja);
  if (!b) return '<p class="maly">Podaj wagę i wzrost, a policzę BMI.</p>';
  return `<div class="suma">${b.wynik.toLocaleString('pl-PL', { minimumFractionDigits: 1 })} <small>BMI</small></div>
    ${b.kategoria ? `<p><span class="ocena ${b.kategoria === 'norma' ? 'dobra' : ''}">${b.kategoria}</span></p><p class="maly">Norma dla dorosłych to 18,5–24,9. BMI nie odróżnia mięśni od tłuszczu.</p>`
      : '<p class="maly">Poniżej 18 lat progi dla dorosłych nie obowiązują. Wynik ocenia się na siatkach centylowych.</p>'}`;
}
const ekranJa = () => `<h1>Ja</h1><form data-f="ja" class="stos" style="margin-top:14px">${POLA_JA.map(([p, t, k]) => `<div><label>${t}<input name="${p}" data-ja="${p}" inputmode="${k}" autocomplete="off" value="${String(stan.ja[p] ?? '').replace('.', ',')}"></label><p class="maly blad" role="alert"></p></div>`).join('')}</form>
  <div class="karta" id="bmi">${wynikBmi()}</div><p class="maly">Zapisuje się samo, tylko w tym telefonie. Nie trafia do tekstu dla Claude.</p>`;

const ekranWiecej = () => `<h1>Więcej</h1><h2>Kopia zapasowa</h2>
  <p class="maly">Dane są tylko w tym urządzeniu. Ostatnia kopia: ${stan.ostatniaKopia ? new Date(stan.ostatniaKopia).toLocaleDateString('pl-PL') : 'jeszcze nie zrobiona'}.</p>
  <div class="stos"><button class="zielony" data-a="eksport">Zapisz kopię do pliku</button><button class="przycisk" data-a="importuj">Wczytaj kopię</button></div>
  <h2>O aplikacji</h2><p class="maly" id="trwalosc"></p><p class="maly" id="wersja"></p>`;

/* ---------- okna ---------- */
function oknoDania(id, nr) {
  const x = nr && L.dzien(stan, id).dania.find((y) => y.nr === nr);
  otworz(`<form data-f="danie" data-x="${id}:${nr || ''}"><h2>${x ? 'Popraw danie' : 'Dodaj danie'}</h2>
    <label>Co zjadłeś?<textarea name="opis" rows="3">${x ? e(x.opis) : ''}</textarea></label>
    <label>Godzina<input type="time" name="godz" required value="${x ? x.godz : '12:00'}"></label><p class="blad" role="alert"></p>
    <div class="stos stopka"><button class="zielony">Zapisz</button>${x ? `<button type="button" class="przycisk zly" data-a="usun" data-x="${id}:${nr}">Usuń danie</button>` : ''}
    <button type="button" class="przycisk" data-a="zamknij">Anuluj</button></div></form>`);
}

function oknoWklejania(tekst = '', blad = '') {
  otworz(`<form data-f="odpowiedz"><h2>Wklej odpowiedź Claude</h2><p class="blad" role="alert">${e(blad)}</p>
    <textarea name="tekst" rows="7" aria-label="Odpowiedź Claude" placeholder="Przytrzymaj tutaj i wybierz Wklej">${e(tekst)}</textarea>
    <div class="stos stopka"><button class="zielony">Dalej</button><button type="button" class="przycisk" data-a="zamknij">Anuluj</button></div></form>`);
}

let doZapisu;
function sprawdzOdpowiedz(tekst) {
  const w = L.czytajOdpowiedz(tekst);
  const p = w.blad ? w : L.podgladOdpowiedzi(stan, w);
  if (p.blad) return oknoWklejania(tekst, p.blad);
  doZapisu = w;
  otworz(`<h2>${e(dlugaData(w.id))}</h2><ul class="lista">${p.wiersze.map((x) => `<li class="wiersz"><div>${e(x.opis)}</div><strong>${kcal(x.kcal)}</strong></li>`).join('')}</ul>
    <div class="suma">${kcal(p.wiersze.reduce((s, x) => s + x.kcal, 0))}</div>
    ${w.ocena ? `<p>${ocena(w.ocena)}</p>` : ''}${w.opinia ? `<p>${e(w.opinia)}</p>` : ''}${p.uwagi.map((u) => `<p class="maly">${e(u)}</p>`).join('')}
    <div class="stos stopka"><button class="zielony" data-a="zapiszOdpowiedz">Zapisz</button><button class="przycisk" data-a="zamknij">Anuluj</button></div>`);
}

async function kopiuj(id) {
  const d = stan.dni[id], tekst = L.tekstDlaClaude(id, d);
  try {
    await navigator.clipboard.writeText(tekst);
  } catch {
    otworz(`<h2>Skopiuj ten tekst</h2><p class="maly">Telefon nie pozwolił skopiować automatycznie. Zaznacz całość i skopiuj.</p>
      <textarea readonly rows="10" id="do-skopiowania" aria-label="Tekst dla Claude">${e(tekst)}</textarea><div class="stopka"><button class="przycisk" data-a="zamknij">Zamknij</button></div>`);
    $('#do-skopiowania').select();
    L.oznaczSkopiowane(d); zapisz();
    return;
  }
  L.oznaczSkopiowane(d); zapisz();
  powiedz('Skopiowane. Wklej w rozmowie z Claude.');
}

/* ---------- kopia ---------- */
async function eksport() {
  stan.ostatniaKopia = Date.now();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([L.doKopii(stan)], { type: 'application/json' }));
  a.download = `jedzenie-${dzis()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  zmien(() => {});
  powiedz('Kopia zapisana w pobranych plikach.');
}
let doWczytania;
function importuj() {
  const p = document.createElement('input');
  p.type = 'file'; p.accept = '.json,application/json';
  p.onchange = async () => {
    try {
      doWczytania = L.zKopii(await p.files[0].text());
      otworz(`<h2>Wczytać kopię?</h2><p>Kopia zawiera dni: ${Object.keys(doWczytania.dni).length}. Zastąpi wszystko, co jest teraz w aplikacji (dni: ${Object.keys(stan.dni).length}).</p>
        <div class="stos stopka"><button class="przycisk zly" data-a="wczytaj">Zastąp dane</button><button class="przycisk" data-a="zamknij">Anuluj</button></div>`);
    } catch (b) { powiedz(b.message); }
  };
  p.click();
}

/* ---------- akcje ---------- */
const rozbij = (x) => { const [id, nr] = x.split(':'); return [id, Number(nr)]; };
let usuniete;
const A = {
  zamknij,
  wstecz: () => { if (bylaNawigacja) history.back(); else location.replace('#/historia'); },
  edytuj: (x) => oknoDania(...rozbij(x)),
  nowe: (id) => oknoDania(id),
  usun: (x) => {
    const [id, nr] = rozbij(x), dania = stan.dni[id].dania;
    usuniete = { id, danie: dania.splice(dania.findIndex((y) => y.nr === nr), 1)[0] };
    zmien(() => {});
    powiedz('Danie usunięte.', 'Cofnij', 'cofnij');
  },
  cofnij: () => { if (usuniete) zmien((s) => L.dzienDoZapisu(s, usuniete.id).dania.push(usuniete.danie)); usuniete = null; },
  pominSen: (id) => zmien((s) => { L.dzienDoZapisu(s, id).senPominiety = true; }),
  kopiuj,
  wklej: async () => {
    let tekst;
    try { tekst = await navigator.clipboard.readText(); } catch { return oknoWklejania(); }
    sprawdzOdpowiedz(tekst);
  },
  zapiszOdpowiedz: () => {
    const w = doZapisu;
    if (!w || !stan.dni[w.id]) return zamknij();
    doZapisu = null;
    zmien((s) => L.zapiszOdpowiedz(s, w));
    powiedz(`Zapisane: ${dlugaData(w.id)}.`);
  },
  eksport, importuj,
  wczytaj: () => { usuniete = null; stan = doWczytania; zapisz(); rysuj(); powiedz('Dane wczytane z kopii.'); },
  aktualizuj: () => { dymek.hidden = true; czekajacy?.postMessage('aktualizuj'); },
};

document.addEventListener('click', (z) => {
  const b = z.target.closest('[data-a]');
  if (!b) return;
  if (dymek.contains(b)) dymek.hidden = true;
  A[b.dataset.a](b.dataset.x);
});

// Szkic zapisujemy chwilę po ostatniej literze i od razu przy wyjściu z aplikacji.
let zegarSzkicu;
const zapiszSzkic = () => { if (zegarSzkicu) { clearTimeout(zegarSzkicu); zegarSzkicu = null; zapisz(); } };
document.addEventListener('input', ({ target: t }) => {
  if (t.id === 'szkic') {
    stan.szkic = t.value;
    clearTimeout(zegarSzkicu); zegarSzkicu = setTimeout(zapiszSzkic, 400);
  } else if (t.dataset.ja) {
    const n = L.pomiar(t.dataset.ja, t.value), zle = Number.isNaN(n);
    // Błąd pokazujemy dopiero po wyjściu z pola, żeby nie krzyczeć w trakcie pisania.
    if (!zle) t.closest('div').querySelector('.blad').textContent = '';
    stan.ja[t.dataset.ja] = zle ? null : n;
    zapisz(); $('#bmi').innerHTML = wynikBmi();
  }
});
document.addEventListener('change', ({ target: t }) => {
  const sen = t.closest('[data-sen]');
  if (sen) { L.dzienDoZapisu(stan, sen.dataset.sen)[t.name] = t.value; zapisz(); }
  if (t.dataset.ja && Number.isNaN(L.pomiar(t.dataset.ja, t.value))) {
    t.closest('div').querySelector('.blad').textContent = { waga: 'Wpisz wagę od 20 do 400 kg.', wzrost: 'Wpisz wzrost od 80 do 250 cm.', wiek: 'Wpisz pełne lata, od 1 do 120.' }[t.dataset.ja];
  }
});
// Enter dodaje danie. „beforeinput” działa też na klawiaturach Androida, które nie zgłaszają klawisza.
document.addEventListener('beforeinput', (z) => {
  if (z.target.id === 'szkic' && /^insert(LineBreak|Paragraph)$/.test(z.inputType)) { z.preventDefault(); z.target.form.requestSubmit(); }
});

const FORMULARZE = {
  dodaj: (f) => {
    const opis = f.opis.value.trim();
    if (!opis) return f.opis.focus();
    clearTimeout(zegarSzkicu); zegarSzkicu = null;
    const teraz = new Date();
    zmien((s) => { s.szkic = ''; L.dodajDanie(s, L.dataZ(teraz), opis, L.godzinaZ(teraz)); });
  },
  danie: (f) => {
    const [id, nr] = rozbij(f.dataset.x), opis = f.opis.value.trim(), godz = f.godz.value;
    if (!opis || !L.poprawnaGodzina(godz)) { f.querySelector('.blad').textContent = 'Wpisz, co to było i o której godzinie.'; return; }
    zamknij();
    zmien((s) => { if (nr) Object.assign(s.dni[id].dania.find((x) => x.nr === nr), { opis, godz }); else L.dodajDanie(s, id, opis, godz); });
  },
  sen: (f) => zmien((s) => Object.assign(L.dzienDoZapisu(s, f.dataset.x), { wstal: f.wstal.value, spac: f.spac.value, senPominiety: true })),
  innyDzien: (f) => { location.hash = `#/dzien/${f.data.value}`; },
  odpowiedz: (f) => sprawdzOdpowiedz(f.tekst.value),
  ja: () => document.activeElement?.blur(),
};
document.addEventListener('submit', (z) => { z.preventDefault(); FORMULARZE[z.target.dataset.f](z.target); });

/* ---------- nawigacja ---------- */
const EKRANY = { dzis: ekranDzis, dzien: ekranDzien, historia: ekranHistoria, ja: ekranJa, wiecej: ekranWiecej };
let tutaj, bylaNawigacja = false, narysowanyDzien;

function rysuj() {
  const [, nazwa, x] = location.hash.split('/');
  const n = Object.hasOwn(EKRANY, nazwa) ? nazwa : 'dzis';
  narysowanyDzien = dzis();
  ekran.innerHTML = EKRANY[n](x);
  document.querySelectorAll('#menu a').forEach((a) => {
    if (a.hash === `#/${n === 'dzien' ? 'historia' : n}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  if (n !== 'wiecej') return;
  const wpisz = (id, t) => { const p = $(id); if (p) p.textContent = t; };
  navigator.storage?.persisted?.().then((t) => wpisz('#trwalosc', t ? 'Telefon chroni zapisane dane przed automatycznym usunięciem.' : 'Dodaj aplikację do ekranu głównego, żeby telefon lepiej chronił dane.'));
  window.caches?.keys().then((k) => { const w = k.findLast((m) => m.startsWith('dieta-')); wpisz('#wersja', w ? `Wersja ${w.replace('dieta-v', '')}. O nowej wersji powiadomię na dole ekranu.` : ''); });
}
window.addEventListener('hashchange', () => {
  bylaNawigacja = true;
  if (Date.now() - dymekOd > 300 && !dymek.querySelector('[data-a=aktualizuj]')) dymek.hidden = true;
  zamknij();
  if (tutaj !== location.hash) scrollTo(0, 0);
  tutaj = location.hash;
  rysuj();
});

// O północy ekran ma pokazać nowy dzień, nawet gdy aplikacja była cały czas otwarta.
const pilnujDaty = () => { if (stan && narysowanyDzien !== dzis()) rysuj(); };
setInterval(pilnujDaty, 20000);
document.addEventListener('visibilitychange', () => { if (!stan) return; if (document.hidden) zapiszSzkic(); else pilnujDaty(); });

/* Druga otwarta karta zapisała dane: wczytaj je, żeby ich nie nadpisać starszymi. */
if (kanal) kanal.onmessage = async () => { stan = await baza.wczytaj(); zamknij(); rysuj(); };

/* ---------- start ---------- */
let czekajacy;
async function pilnujAktualizacji() {
  if (!('serviceWorker' in navigator)) return;
  const mialKontrole = !!navigator.serviceWorker.controller;
  let odswiezam = false;
  navigator.serviceWorker.addEventListener('controllerchange', async () => {
    if (!mialKontrole || odswiezam) return;
    odswiezam = true; zapiszSzkic(); await kolejka; location.reload();
  });
  const r = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  const nowa = (w) => { czekajacy = w; powiedz('Jest nowa wersja aplikacji.', 'Odśwież', 'aktualizuj'); };
  if (r.waiting && mialKontrole) nowa(r.waiting);
  r.addEventListener('updatefound', () => {
    const w = r.installing;
    w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) nowa(w); });
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
}

try {
  stan = await baza.wczytaj();
  tutaj = location.hash;
  rysuj();
} catch (b) {
  // Bez odczytu nie rysujemy ekranów, więc nic nie nadpisze istniejących danych.
  console.error(b);
  stan = undefined;
  ekran.innerHTML = `<h1>Nie mogę odczytać danych</h1><p>${e(b.message)}</p><p>Niczego nie skasowałem. Zamknij aplikację i otwórz ją jeszcze raz.</p>`;
  $('#menu').hidden = true;
}
pilnujAktualizacji().catch((b) => console.warn('Tryb offline niedostępny', b));
