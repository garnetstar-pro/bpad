# Psaní bez registrace — design spec

Stav: schváleno a implementováno.

## Cíl

Návštěvník může na bpad.pro hned psát a účet si založí, až když chce poznámku uložit. Podle Keyword Planneru lidé hledají `online notepad` (řádově statisíce hledání měsíčně v USA a Indii), zatímco „notepad with password“ a podobná slova jen stovky. bpad jim dnes před prvním písmenem ukáže registraci.

Anti-cíle:

- ukládat na server cokoliv od člověka bez účtu,
- nechat po něm čitelný text v prohlížeči,
- měřit, kolik lidí psalo a nezaregistrovalo se.

## Rozhodnuto s uživatelem

Text žije **jen v otevřené záložce**. Přežije obnovení stránky, po zavření záložky zmizí a prohlížeč na to předem upozorní.

## Zvažované přístupy

1. **Jen v záložce — vybráno.** Bez hesla není klíč, kterým by šel text smysluplně zašifrovat. Kdo upozornění přejde, o text přijde; proto je to napsané přímo pod editorem.
2. Čitelně v `localStorage`. Text by přečetl každý, kdo na tom počítači otevře bpad, což popírá hlavní slib aplikace.
3. Anonymní účet na serveru, později převedený na skutečný. Obcházel by ochranu proti robotům a ukládal data lidí, kteří se nikdy nevrátí.

## Chování

### Editor na landing page

- V hero části je vedle nadpisu editor: textové pole, přepínač Write / Preview, tlačítka **Save to a free account** a **Clear**.
- Pod ním stojí: „Only in this tab. Nothing has been sent. Closing the tab deletes it.“
- Srovnání čitelné poznámky a ciphertextu (`CompareNote`) se přesune do vlastní sekce níž.
- Jedna poznámka, bez tagů. Vložení obrázku nic nenahraje a ukáže větu, že obrázky jdou přidat po založení účtu.
- Tlačítko **Log in** nahoře zůstává.
- Uživatel, kterého si prohlížeč pamatuje, vidí jako dosud odemykací obrazovku.

### Uložení

1. **Save** s prázdným textem jen přenese kurzor do editoru. Text nad limit jedné poznámky (asi 45 KB) se odmítne hned tady, ne až po registraci.
2. Otevře se registrace s větou, že poznámka čeká a uloží se do účtu. Přepnutí na přihlášení, obnovu účtu i návrat zpět text zachová.
3. **Po registraci se poznámka uloží hned, ještě před obrazovkou s recovery code.** Kdo záložku zavře na ní, o text nepřijde.
4. Po přihlášení nebo obnově účtu se poznámka uloží a přidá k ostatním.
5. Uložená poznámka se otevře a text ze záložky se smaže. Maže se až po potvrzení od serveru.
6. Když uložení selže (výpadek, plný neověřený účet), v aplikaci se ukáže hláška s textem poznámky a tlačítky **Try again** a **Copy**. Poznámka se nesmí uložit dvakrát ani při souběhu kroků 3 a 4.

### Obnovení stránky

Text se průběžně zapisuje do `sessionStorage` a po načtení se vrátí **jen při obnovení stránky** (`PerformanceNavigationTiming.type === 'reload'`). Při jiném načtení se zahodí, protože prohlížeč umí znovu otevřít zavřenou záložku i s jejím `sessionStorage` a na cizím počítači by to mohl udělat někdo jiný.

Ověřeno v Chrome 159: obnovení stránky hlásí `reload`, zatímco znovu otevřená záložka, zkopírovaná záložka i restart prohlížeče hlásí `back_forward`. Text se proto maže hned při prvním jiném načtení a navíc platí jen minutu od posledního zápisu, pro případ, že by se jiný prohlížeč choval jinak. Stránka oživená z paměti tlačítkem Zpět (`pageshow` s `persisted`) se vyprázdní také.

Dokud je v editoru text, upozorní prohlížeč i při odchodu na jinou stránku (`beforeunload`).

## Části řešení

| Soubor | Změna |
|---|---|
| `guestNote.ts` (nový) | text v paměti a v `sessionStorage`, pravidlo obnovení, `saveGuestNote()` s ochranou proti dvojímu uložení |
| `GuestEditor.tsx` (nový) | malý editor pro landing page; stávající `Editor.tsx` počítá s účtem, tagy a nahráváním obrázků, proto se neupravuje |
| `Landing.tsx`, `Landing.css` | editor v hero, přesun `CompareNote` |
| `AuthGate.tsx` | věta o čekající poznámce, uložení hned po registraci |
| `GuestNoteSaver.tsx` (nový), `App.tsx` | uložení po přihlášení, hláška při chybě |
| `AuthContext.tsx` | odhlášení smaže i text, který se nepodařilo uložit |
| `en.ts` | texty |
| `generate-seo-pages.js` | tlačítko na `/notepad-with-password` povede na editor; odpověď na „Can I use it without an account?“; privacy policy |

**API se nemění.** Tím, že účet dál vzniká jen registrací, zůstává i ochrana proti robotům.

`guestNote.ts` je výjimka z pravidla `storageFor(username)`: žádný uživatel ještě neexistuje a `localStorage` se nepoužije. Zapíše se do CLAUDE.md.

## Privacy policy

Do části „Cookies and your browser“ přibude: text napsaný bez účtu zůstává nezašifrovaný jen v otevřené záložce a na server se neposílá.

## Dopad na statistiku registrací

Kdo si založí účet přes rozepsanou poznámku, bude rovnou počítán jako „něco napsal“. To je správně, jen se tím číslo přestane dát srovnat s dřívějšími registracemi. „Vrátil se“ zůstává srovnatelné a je důležitější.

## Testy

- `guestNote.test.ts`: obnovení jen po `reload`, smazání až po úspěchu, zachování po chybě, jediné uložení při dvou souběžných voláních, limit délky.
- Průchod v Chrome nad produkčním buildem s CSP: psaní → registrace → poznámka v účtu; psaní → přihlášení; výpadek při ukládání; obnovení stránky; znovu otevřená záložka; mobilní šířka.
- Během psaní neodejde žádný request.

## Mimo rozsah

Více poznámek bez účtu, obrázky bez účtu, zápis do katalogů a stránka „Standard Notes alternative“ (navazující kroky).
