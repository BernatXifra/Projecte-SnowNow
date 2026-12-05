# Suposicions de l'app mòbil sobre l'API

Què fa servir l'app mòbil del backend. ✅ vol dir que ja existeix i l'app hi està adaptada
(comprovat contra el backend real l'1 de desembre de 2026). ⏳ vol dir que **encara no existeix**:
l'app ja ho fa servir, i si el backend ho fa exactament així funcionarà sense tocar res. Si decidiu
un altre nom o format, aviseu i s'adapta l'app.

Mentre les ⏳ no hi siguin, l'app funciona igual: els camps que falten no es mostren i els
filtres que el backend no coneix s'ignoren.

## Resum: què queda pendent

Només el **mòdul 2 (Estacions)**:

1. Pistes per color a cada estació (`slopes`) i el filtre `difficulty` a la cerca → punts 1 i 4 ✅.
2. Tipus de neu (`snowType`) i visibilitat (`visibility`) → punts 2 i 3 ✅.
3. `GET /api/resorts/:id` → punt 5 ✅.
4. Cerca amb paraules a mitges ("Grand" → Grandvalira) → punt 7b ✅.
5. Comparador de dues estacions → punt 8 ✅.

La resta (login, lloguer, rànquing i pistes en temps real) ja està feta.

---

## Per a tots · Esquiador i login ✅

Login i registre a `/api/skiers` amb comptes demo (`skier_001` Marc Soler, `skier_002` Laia Puig...)
i mode convidat. L'esquiador actiu es gestiona a `snownow-mobile/src/context/AuthContext.tsx`.
Tots els mòduls fan servir el mateix format de `skierId`.

## Per a tots · Identificador d'estació ✅

`resortId` a tots els mòduls és **l'`_id` de MongoDB de l'estació** de la col·lecció `resorts`,
en text (24 caràcters). Per exemple `"6aff0ca582d5ecf3fdfe5adb"` per a La Molina.
Ja ho fan Lloguer, Rànquing (seed de sessions) i Pistes.

---

## Mòdul 2 · Estacions (`resorts`)

Codi del mòbil afectat: `snownow-mobile/src/api/resorts.ts`.

### 1. Pistes per color de dificultat: camp `slopes` ✅

La dificultat va pels colors de pista (verda, blava, vermella, negra). L'app suposa que cada
estació de la **cerca** porta quantes pistes té de cada color:

```json
"slopes": { "green": 15, "blue": 34, "red": 23, "black": 5 }
```

- Claus en anglès i sempre les quatre (amb `0` si no n'hi ha cap).
- A la llista d'Estacions surt un punt de color amb el número al costat.
- **Idea:** aquestes dades ja existeixen a `slopes_and_lifts` (mòdul 1): `/api/slopes/summary`
  ja les calcula per estació (`byDifficulty`). La cerca les podria afegir amb un `$lookup` a
  `slopes_and_lifts` en lloc de guardar-les a mà.
- La pantalla de **detall** d'estació ja les mostra fent servir `/api/slopes/summary`, així que
  allà no cal res.

### 2. Tipus de neu: camp `snowType` ✅

```json
"snowType": "powder"
```

Valors possibles: `"powder"` (pols), `"packed"` (dura), `"spring"` (primavera), `"artificial"`.

### 3. Visibilitat: camp `visibility` ✅

```json
"visibility": "good"
```

Valors possibles: `"good"`, `"moderate"`, `"poor"`. El backend consulta la visibilitat actual
per les coordenades GeoJSON de l'estació a [Open-Meteo](https://open-meteo.com/en/docs) i la
classifica així: bona (>= 10.000 m), moderada (>= 4.000 m) i poca (< 4.000 m). La resposta es
guarda en memòria durant 10 minuts; si el proveïdor no respon, el camp és `null` i el backend
registra l'error. Aquesta dada meteorològica no indica l'estat de la neu a les pistes.

### 4. Filtre per dificultat a la cerca: paràmetre `difficulty` ✅

```
GET /api/resorts/search?difficulty=red
```

- Valors: `green`, `blue`, `red`, `black` (un sol valor).
- Ha de tornar les estacions que tenen **almenys una pista** d'aquell color.
- La resta de paràmetres i la resposta (`total`, `pages`, `data`...) igual que ara.
- El backend valida el valor i filtra per pistes de `slopes_and_lifts`.

### 5. Detall d'una estació: `GET /api/resorts/:id` ✅

```
GET /api/resorts/6aff0ca582d5ecf3fdfe5adb
→ { "success": true, "data": { "_id": "...", "name": "La Molina", "...": "mateixos camps que a la cerca" } }
```

Si no existeix: `404` amb `{ "success": false, "error": "Estació no trobada" }`.

### 6. Exemple complet d'una estació tal com l'espera l'app

```json
{
  "_id": "6aff0ca582d5ecf3fdfe5adb",
  "name": "La Molina",
  "country": "Espanya",
  "region": "Cerdanya",
  "description": "Estació de muntanya gestionada per FGC Turisme.",
  "skiAreaKm": 71,
  "altitudeMeters": { "base": 1667, "summit": 2537 },
  "services": ["Escola d'esquí", "Lloguer", "Restaurant"],
  "slopes": { "green": 15, "blue": 34, "red": 23, "black": 5 },
  "snowType": "packed",
  "visibility": "good"
}
```

Els valors de `services` i `snowType` d'aquest exemple són il·lustratius. `visibility` s'obté en
temps real d'Open-Meteo quan el servei està disponible.

### 7b. Cerca amb paraules a mitges ✅

La cerca `$text` només troba **paraules senceres**. El backend combina aquests resultats amb
coincidències parcials del nom, insensibles a majúscules i accents:
`q=Grand`, `q=gran`, `q=Grandvalir` i `q=Grand Valira` troben Grandvalira sense perdre els
resultats de text en altres camps.

La resposta es manté igual que abans, i l'índex de text continua prioritzant les coincidències
de paraula sencera.

### Pendent de confirmar

- **`skiAreaKm`**: l'app el mostra com a quilòmetres de pistes ("71 km").

### 8. Comparador de dues estacions ✅

Des de la llista d'estacions, selecciona'n exactament dues i prem **Comparar**.

```
GET /api/resorts/compare?ids=<id1>,<id2>
```

La resposta retorna `{ "success": true, "data": [<estació1>, <estació2>] }`, preservant l'ordre
dels identificadors. Cada estació inclou els camps de cerca, inclosos els recomptes `slopes`.
La pantalla compara ubicació, superfície, cotes, pistes per color, tipus de neu, visibilitat i
serveis. Calen dos ObjectId vàlids i diferents; si no existeixen totes dues estacions, respon 404.

---

## Mòdul 4 · Lloguer (`rental_inventory`) ✅

L'app fa servir exactament el format de la PR #6 (`snownow-mobile/src/api/rentals.ts`) i ja hi
ha material a les 5 estacions.

- **Atributs:** `brand` i `model` a totes les peces, més `lengthCm` (esquís i snowboard),
  `sizeEU` (botes) o `size` (casc: `"S"`, `"M"`, `"L"`).
- **Reservar i anul·lar:** la peça assignada ve plana (`itemId`, `name`, `fit`, `attributes`) al
  costat de `reservation`.
- **Reserves d'un esquiador:** `GET /api/rentals/reservations/:skierId`, incloses les anul·lades.

---

## Mòdul 3 · Rànquing i telemetria ✅

Fet pel company del mòdul 3, tant al backend com a l'app (rànquing amb filtres, baixades amb GPS,
mapa 3D, estadístiques i sessions a prop amb `$near`).

---

## Mòdul 1 · Pistes en temps real ✅

Fet amb el contracte que suposava l'app (`snownow-mobile/src/api/slopes.ts` i
`src/hooks/useSlopesLive.ts`):

- **Documents** de `slopes_and_lifts` amb `type` (`slope`/`lift`), `name`, `status`
  (`open`/`closed`), `difficulty` (pistes) i `waitMinutes` (remuntadors).
- **Estat inicial:** `GET /api/slopes?resortId=...`.
- **Temps real:** WebSocket `ws://<IP>:5000/ws/slopes` amb `{ "type": "slope.updated", "data": <document sencer> }`
  des d'un Change Stream amb `fullDocument: "updateLookup"`.
- **Resum per estació:** `GET /api/slopes/summary?resortId=...` (el fa servir el detall d'estació).
- **Operari:** `PATCH /api/slopes/:id` i la pàgina web `/operari`.
- **Mapa 3D:** la pestanya Pistes de l'app té "Llista | Mapa 3D", que mostra `/mapa?resortId=...&embed=1`
  (amb `&theme=dark` en mode fosc) dins un WebView.

**Suggeriment (opcional):** el seed crea totes les pistes amb `status: "open"`. Com que la temporada
encara no ha començat, potser seria més realista posar-ne algunes tancades per a la demo.
