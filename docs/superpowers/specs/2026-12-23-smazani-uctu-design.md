# Smazání účtu — design spec

Stav: schváleno 23. 12. 2026 s tím, že feedback se nemaže.

## Cíl

Uživatel si může sám a natrvalo smazat účet i všechna data. Dnes to neumí ani aplikace, ani API. Bez toho nechceme zvát cizí lidi.

## Co uživatel uvidí

Poslední sekce na stránce Account, „Delete account":

1. Krátký text a tlačítko „Delete account…". Tlačítko jen rozbalí potvrzení, nic nemaže.
2. Potvrzení řekne, co zmizí (účet, N poznámek a jejich obrázky), že to nejde vrátit, a nabídne odkaz na sekci Backup na téže stránce.
3. Pole pro heslo a tlačítko „Delete my account and N notes".
4. Během mazání „Deleting…". Záložku je lepší nezavírat, ale když se zavře, nic se nerozbije (viz Přerušené mazání).
5. Po dokončení odhlášení a landing page s hláškou „Your account was deleted."

Offline je sekce neaktivní. Kdo heslo nezná (odemyká biometrikou), nastaví si nové přes recovery code.

## Co se smaže

| Data | Kde |
|---|---|
| Obrázky (ciphertext) | Blob Storage `note-images`, prefix `<username>/` |
| Metadata obrázků | Cosmos `images` |
| Poznámky | Cosmos `notes` |
| Rezervace e-mailu | Cosmos `email_index` |
| Účet | Cosmos `users`, vždy poslední |
| Data v tomto prohlížeči | cache, auth materiál, drafty, preference, `bpad.lastUser`, biometrika tohoto uživatele |

Uživatelské jméno i e-mail jsou potom volné k nové registraci.

### Co zůstane a uživatel to má vědět

- **Další zařízení:** zašifrovaná offline cache tam zůstane, dokud se nevymažou data prohlížeče. Text v potvrzení na to upozorní.
- **Stažené backupy.**
- **Zálohy Azure:** Cosmos DB ve výchozím nastavení drží dvě poslední zálohy po 4 hodinách. Blob Storage může mít zapnutý soft delete. Skutečné nastavení je potřeba ověřit v portálu a uvést v privacy policy.
- **Zprávy z feedbacku**, v Cosmos `feedback` i ve schránce provozovatele, včetně uživatelského jména. Rozhodnutí provozovatele; potvrzení to uživateli řekne a musí to být i v privacy policy.

## Zvažované přístupy

1. **Okamžité smazání po částech — doporučeno.** API maže nejvýše zhruba 20 s na request a vrátí, jestli je hotovo; klient volá znovu. Důvod: request na SWA smí trvat nejvýše 45 s, ale účet může mít až 1000 poznámek po 10 obrázcích.
2. **Odklad 14 dní s možností návratu.** Chrání před omylem, ale potřebuje úlohu spouštěnou časem. Managed functions v SWA podporují jen HTTP trigger, takže by přibyla další služba. Před omylem chrání heslo a nabídka backupu.
3. **Žádost e-mailem a ruční mazání.** Skoro bez kódu, ale pomalé, závislé na provozovateli a snadno se na něco zapomene.

## API

`POST /api/auth/delete-account`, tělo `{ authVerifier }`, session token v `X-Auth-Token`.

- Platí rate limit pro auth. Špatné heslo vrací 403, ne 401, protože 401 klient chápe jako vypršelou session.
- `200 { "done": false }` znamená „zavolej znovu", `200 { "done": true }` hotovo.

Logika bude v novém `api/account_ops.py` po vzoru `images_ops.py`, aby šla testovat s in-memory repositories. Pořadí:

1. Označit účet `deleting = true` a přepsat obě obálky klíče (`wrapped_data_key_pw`, `wrapped_data_key_rec`) prázdnou hodnotou. **To je bod, odkud není návrat:** i kdyby další krok selhal, ze serverových dat už poznámky nikdo nerozšifruje.
2. Smazat soubory obrázků, potom jejich metadata.
3. Smazat poznámky.
4. Uvolnit e-mail.
5. Smazat uživatele.

Každý krok jde bezpečně opakovat.

### Mazání souborů

- `AzureBlobStore.delete()` dnes polyká všechny chyby. Pro smazání účtu přibude varianta, která toleruje jen „blob neexistuje" a ostatní chyby vyhodí. Jinak bychom ohlásili hotovo a soubory by zůstaly.
- Soubory se hledají podle prefixu, ne jen podle metadat, aby se našly i ty, na které se dřív zapomnělo.
- Username může obsahovat `/`. Uživatel `a` proto nesmí smazat soubory uživatele `a/b`: bere se jen blob, kde za prefixem není další `/`.

### Přerušené mazání

Účet s `deleting = true` nesmí nic jiného než dokončit smazání:

- Ostatní endpointy vrací 401.
- Přihlášení se správným heslem spustí další část mazání a vrátí 410. Klient ukáže „This account is being deleted" a volání opakuje, dokud není hotovo.
- `recover` vrací 410 a nic nemění.

Pokud se uživatel už nevrátí, zbytek zůstane na serveru, nečitelný. Selhání se loguje bez uživatelského jména.

## Bezpečnost: tokeny přežívají účet

Session token je bezstavový a platí 8 hodin. Dnes by po smazání účtu:

- šlo z jiného zařízení dál ukládat poznámky pod neexistujícího uživatele,
- a kdyby si jméno mezitím zaregistroval někdo jiný, **starý token by platil pro jeho účet** a mohl by mu mazat poznámky.

Proto `_require_user` nově načte uživatele a token odmítne, když uživatel neexistuje, má `deleting`, nebo je token (`iat`) starší než založení účtu. Stojí to jedno čtení z Cosmos DB na request.

Související opravy, bez kterých by ochrana nebyla úplná:

- **`auth/change-password` se odstraní.** Stačí mu token, současné heslo nechce, takže by se jím potvrzení heslem dalo obejít. Frontend ho nevolá.
- **`save_user` v Cosmos použije `replace` místo `upsert`,** aby souběžný request nemohl smazaný účet znovu vytvořit.

Vědomě přijaté zbytkové riziko: request, který prošel kontrolou těsně před označením účtu, může ještě zapsat jednu poznámku, a SAS URL pro nahrání obrázku platí do 15 minut. V obou případech zůstane jen ciphertext bez klíče.

## Frontend

- `authApi.ts`: `deleteAccount(password)` odvodí verifier a volá endpoint, dokud nepřijde `done`. Po síťové chybě nabídne pokračování.
- `publicComputer.ts`: `forgetUser(username)` smaže vše, co uživateli patří podle `ownsKey()`, i `bpad.lastUser` a biometriku. Data ostatních uživatelů nechá.
- Nová komponenta `DeleteAccount.tsx`; `Account.tsx` je už teď dlouhý.
- Texty do `i18n/en.ts`, zmínka do `featuresData.ts`.

## Testy

- API: smaže se vše uvedené v tabulce a nic jiného uživatele, včetně dvojice `a` a `a/b`; špatné heslo nesmaže nic; přerušení po každém kroku a dokončení; přerušení kvůli časovému limitu; chyba Blob Storage neohlásí `done`; starý token neplatí ani po nové registraci stejného jména.
- Frontend: opakování do `done`; `forgetUser` nechá data ostatních.
- Ručně na dev: účet s poznámkami a obrázky, kontrola v Data Explorer a Blob Storage, že po něm nic nezbylo. In-memory testy skutečné Azure volání neověří.

## Mimo rozsah

- Mazání neaktivních účtů.
- Potvrzovací e-mail. E-mail je best-effort a smazání na něm nesmí záviset.
- Privacy policy a měření, mají vlastní návrh.
