# Volba „This isn't my computer" — design spec

## Cíl

Landing page zve k používání bpadu na cizích počítačích (škola, knihovna). Po normálním přihlášení ale v prohlížeči zůstává uživatelské jméno, zašifrovaná kopie poznámek a obálka klíče, a to i po odhlášení. S touto volbou po uživateli v úložišti prohlížeče nezůstane nic.

## Chování

- Checkbox „This isn't my computer" je na přihlášení, registraci i obnově hesla. Výchozí stav je vypnuto; po použití zůstane v téže záložce předvyplněný.
- Data uživatele (offline cache, auth materiál, drafty, preference, limity) se drží jen v paměti záložky. Zavření záložky, reload i odhlášení je zahodí.
- Pokud v prohlížeči zůstala data z dřívějšího normálního přihlášení téhož uživatele, přesunou se do paměti a z `localStorage` se smažou, včetně biometrického odemykání. Rozepsaný draft se tím neztratí. Data jiných uživatelů zůstanou beze změny.
- Auto-lock je nejvýše 5 minut, i když má účet nastaveno déle nebo „nikdy". Uložená preference se nemění.
- Biometrické odemykání se nenabízí.
- Draft v paměti nepřežije zavření záložky, proto prohlížeč varuje, dokud není poznámka uložená.
- API posílá `Cache-Control: no-store`, aby odpovědi nezůstaly v HTTP cache.

## Zvažované přístupy

1. **`storageFor(username)` — zvoleno.** Jedno místo rozhoduje, zda se zapisuje do `localStorage`, nebo do `Map`. Vazba na uživatele (ne na globální přepínač) znamená, že ani zápis dokončený až po odhlášení neskončí na disku.
2. Smazat `localStorage` při odhlášení. Nefunguje, když uživatel jen zavře záložku nebo prohlížeč spadne.
3. `sessionStorage`. Prohlížeč ho může zapsat na disk a obnovit spolu se záložkou.

## Mimo rozsah

- Historie prohlížeče (adresy `/notes/…` a `bpad.pro/https://…`), stažené soubory a uložení hesla do prohlížeče. Na heslo upozorňuje text u checkboxu.
- Malware a keylogger na cizím počítači.
