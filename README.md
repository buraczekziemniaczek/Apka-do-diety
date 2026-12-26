# Apka-do-diety
Dziennik jedzenia: zapisujesz, co zjadłeś, kopiujesz dzień do Claude, wklejasz odpowiedź z kaloriami i opinią. PWA po polsku, bez frameworków, działa offline.

- `js/logika.js`: dni, dania, BMI, tekst dla Claude i odczyt jego odpowiedzi
- `js/baza.js`: zapis w telefonie (IndexedDB)
- `js/app.js`: ekrany
- `testy/`: `npm test`

**Po każdej zmianie plików podnieś `WERSJA` w `sw.js`** (np. `dieta-v2`), inaczej telefon zostanie przy starej wersji.
Dane użytkownika są w IndexedDB i aktualizacja ich nie rusza. Nie zmieniaj nazwy bazy w `js/baza.js`.

## Instalacja na telefonie
1. W repozytorium: Settings → Pages → Deploy from a branch → `main` / `(root)`.
2. Otwórz adres strony w Chrome i wybierz „Dodaj do ekranu głównego”.
