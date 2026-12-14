# Lost and Found

Platformë web për sendet e humbura dhe të gjetura në fakultet. Studentët dhe stafi mund të shohin njoftimet, të kërkojnë sipas llojit dhe kategorisë, dhe pasi të hyjnë në llogari, të raportojnë një send me foto opsionale.

## Faqet

| Faqja | Përmbajtja |
|---|---|
| `index.html` | Ballina, me slider me këshilla se ku të kërkosh |
| `njoftimet.html` | Lista e sendeve të humbura dhe të gjetura |
| `raporto.html` | Formulari për raportimin e një sendi (kërkon llogari) |
| `login.html` | Hyrja në llogari dhe profili |
| `register.html` | Krijimi i llogarisë |

Të gjitha faqet kanë të njëjtën menu navigimi.

## Teknologjitë

- **Frontend:** HTML, CSS (Flexbox, Media Queries) dhe JavaScript, pa librari.
- **Backend:** Node.js 22.13 ose më i ri, Express 5 dhe SQLite (`node:sqlite`, pa paketë shtesë).

## Si ta nisni

```sh
npm install
npm run dev     # hap serverin në http://127.0.0.1:3000
npm run seed    # opsionale: shton llogari dhe njoftime demo
```

`npm run seed` shton tri llogari demo (`arta@demo.test`, `blerim@demo.test`, `era@demo.test`, fjalëkalimi `demo1234`) dhe nëntë njoftime. Nëse llogaritë demo ekzistojnë, nuk shton asgjë.

Variablat opsionale:

| Variabla | Parazgjedhja | Përdorimi |
|---|---|---|
| `PORT` | `3000` | Porti i serverit |
| `LOST_FOUND_DB` | `data/lost-found.sqlite` | Skedari i databazës; `:memory:` për një databazë të përkohshme |

## Struktura e folderëve

```
public/            faqet që i sheh përdoruesi
  css/             style.css (i përbashkët), auth.css, report.css
  js/              main.js (i përbashkët), auth.js, report.js
  images/          logo.svg
  *.html           pesë faqet
server.js          nis serverin dhe lidh rrugët e API-së
auth.js            regjistrimi, hyrja dhe sesionet
reports.js         njoftimet dhe fotot
database.js        lidhja me SQLite dhe ndihmësit e databazës
scripts/seed.js    të dhënat demo
data/              databaza (krijohet vetë, nuk ruhet në Git)
```

## API

Të gjitha përgjigjet janë JSON. Gabimet kthejnë `{ "message": "..." }` në shqip.

### Llogaria

| Metoda | Rruga | Të dhënat | Përshkrimi |
|---|---|---|---|
| POST | `/api/auth/register` | `name`, `email`, `password` (6–128 karaktere), `faculty`, `role` (`student`/`staff`), `terms: true` | Krijon llogarinë dhe e hap sesionin |
| POST | `/api/auth/login` | `email`, `password`, `remember` (opsionale) | Me `remember: true` sesioni zgjat 30 ditë |
| GET | `/api/auth/session` | – | Përdoruesi i kyçur, ose `null` |
| DELETE | `/api/auth/session` | – | Del nga llogaria |

### Njoftimet

| Metoda | Rruga | Llogari | Përshkrimi |
|---|---|---|---|
| GET | `/api/njoftimet` | jo | Lista, 12 për faqe. Filtrat: `lloji` (`lost`/`found`), `kategoria`, `statusi` (`open`/`resolved`, parazgjedhja `open`), `q` (kërkim), `faqja` |
| GET | `/api/njoftimet/:id` | jo | Një njoftim |
| GET | `/api/njoftimet/:id/foto` | jo | Fotoja e njoftimit |
| POST | `/api/njoftimet` | po | Raporton një send: `type`, `category`, `title`, `location`, `date`, `description`, `photo` (opsionale, base64), `requestId` |
| GET | `/api/njoftimet/te-miat` | po | Njoftimet e mia |
| PATCH | `/api/njoftimet/:id` | pronari | `{ "resolved": true }` kur sendi i është kthyer pronarit |
| DELETE | `/api/njoftimet/:id` | pronari | Fshin njoftimin dhe foton |

Kategoritë: `electronics`, `documents`, `keys`, `clothing`, `bags`, `other`.

## Ekipi

- [Vigan-dev](https://github.com/Vigan-dev): frontend
- [Selca-Drin](https://github.com/Selca-Drin): backend
