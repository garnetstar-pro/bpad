# Měření registrací podle zdroje — design spec

Stav: návrh, čeká na schválení.

## Cíl

Po malé reklamě vědět, kolik lidí z ní se zaregistrovalo, kolik z nich si něco napsalo a kolik se vrátilo. Bez toho by se za reklamu platilo naslepo.

Anti-cíl: sledovat chování uživatelů. Žádné cookies, žádný skript třetí strany, žádný záznam o návštěvách.

## Co se bude vědět

Pro každý zdroj (`ads1`, …, „bez zdroje"):

| Číslo | Definice |
|---|---|
| Registrace | počet účtů |
| Ověřený e-mail | `email_verified` |
| Něco napsal | má aspoň 2 poznámky, nebo nějakou upravil (první poznámka je uvítací) |
| Vrátil se | vytvořil nebo upravil poznámku 7 a více dní po registraci; počítá se jen z účtů starších 14 dní |

Kliky a cenu ukáže Google Ads. Cenu za registraci a za vracejícího se uživatele dopočítá provozovatel.

## Klíčové zjištění

Kromě zdroje je vše odvoditelné z metadat, která server už má: `users.created_at`, `notes.created_at` a `notes.updated_at`. **Nově se ukládá jen `source` u účtu.** Obsah poznámek zůstává nečitelný a skript si ciphertext ani nestahuje.

## Zvažované přístupy

1. **`source` u účtu a skript nad stávajícími daty — doporučeno.** Nejméně kódu i nových údajů.
2. Souhrnné čítače v novém containeru. Čísla by nebyla spojená s účtem, ale aby se každý započítal jen jednou, musely by se u účtu ukládat příznaky. Údajů by tedy bylo víc, ne méně.
3. Google Ads conversion tag nebo analytická služba. Reklama by se uměla sama optimalizovat, ale skript třetí strany nesedí k E2E aplikaci, vyžadoval by uvolnit Content Security Policy a nejspíš i souhlas s cookies.

## Jak zdroj projde aplikací

1. Reklama vede na `/notepad-with-password?src=ads1`.
2. Malý vlastní skript `/src.js` na statických stránkách přidá `src` k odkazům, které vedou do aplikace (`/` a `/?signup`). CSP povoluje jen skripty z vlastní domény, takže musí být v samostatném souboru.
3. Aplikace si při startu přečte `src` z adresy a drží ho **jen v paměti záložky**. Při registraci ho pošle v nepovinném poli `source`.
4. API uloží hodnotu, jen když odpovídá `[a-z0-9]{1,16}`. Jinak ji tiše zahodí; kvůli měření nesmí registrace selhat.

`source` se nevrací v žádné odpovědi API. Se smazáním účtu zmizí.

## Výpis

`api/signup_stats.py`, spouští provozovatel u sebe s **read-only** connection stringem z portálu:

    COSMOS_CONNECTION_STRING=… COSMOS_DATABASE=bpad-prod python signup_stats.py --since 2027-01-10

Vypíše jen tabulku počtů, nikdy jména ani e-maily. Nic nezapisuje. Výpočet je oddělená čistá funkce, aby šel testovat.

Nevzniká žádný admin endpoint: neveřejná čísla nemají být za veřejnou adresou.

## Meze

- Kdo z reklamy odejde a zaregistruje se později nebo jinde, počítá se jako „bez zdroje". Řešila by to cookie, kterou nechceme.
- Kdo poznámky jen čte, nepočítá se jako vracející se. Číslo je tedy spíš podhodnocené.
- Smazané účty ve výpisu chybí.
- `src` si může kdokoliv vymyslet. Na malý test to nevadí.
- Při jednotkách registrací jsou procenta jen orientační, proto výpis ukazuje hlavně počty.

## Nastavení Google Ads

Vypnout **auto-tagging**, jinak Google přidá k adrese identifikátor kliknutí `gclid`. Aplikace ho nečte ani neukládá, ale není důvod ho dostávat.

## Privacy policy

Musí uvést, že u účtu ukládáme, z jaké kampaně registrace přišla, a že z časů poznámek počítáme souhrnnou statistiku. Jestli je k tomu potřeba něco dalšího, posoudí člověk, který rozumí GDPR.

## Testy

- API: platný zdroj se uloží; neplatný, příliš dlouhý a chybějící registraci neshodí; zdroj není v `auth/me`.
- Výpočet: uvítací poznámka se nepočítá jako „něco napsal"; hranice 7 a 14 dní; import starých poznámek není návrat; poznámky bez `updated_at`.
- Frontend: čtení `src` z adresy. V prohlížeči celá cesta od statické stránky po registraci a kontrola, že v `localStorage` ani cookies nic nepřibylo.

## Mimo rozsah

- Počítání návštěv stránek a kroků ve formuláři.
- Automatické posílání konverzí do Google Ads.
