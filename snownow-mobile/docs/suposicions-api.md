# Suposicions de l'app mòbil sobre l'API

L'app mòbil ja fa servir aquests camps i rutes. Les marcades amb ⏳ **encara no existeixen al
backend**: si el backend les fa exactament així, l'app funcionarà sense tocar res. Si decidiu un
altre nom o format, aviseu i s'adapta l'app. Les marcades amb ✅ ja estan fetes i l'app ja hi
està adaptada.

Mentre les ⏳ no hi siguin, l'app funciona igual: els camps que falten no es mostren i els
filtres que el backend no coneix s'ignoren.

---

## Per a tots · Esquiador de la demo ⏳

Encara no hi ha login. L'app fa servir sempre el mateix esquiador, el del seed del rànquing:

```json
{ "skierId": "skier_001", "skierName": "Marc Soler" }
```

- Aquest `skierId` és el que s'envia a les reserves de lloguer i el que es buscarà al rànquing.
- Cal que **tots els mòduls facin servir el mateix format de `skierId`** (`skier_001`, `skier_002`...).
- A l'app està en un sol fitxer (`snownow-mobile/src/session.ts`); quan hi hagi login només canvia això.

## Per a tots · Identificador d'estació

`resortId` a tots els mòduls és **l'`_id` de MongoDB de l'estació** de la col·lecció `resorts`,
en text (24 caràcters). Per exemple `"6aff0ca582d5ecf3fdfe5adb"` per a La Molina.

- ✅ Lloguer: ja ho fa (PR #6).
- ⏳ Rànquing: el seed de sessions encara fa servir `"baqueira-beret"`, `"grandvalira"`...
  A més, ara mateix **no hi ha cap sessió** a la base de dades (el rànquing de l'app surt buit):
  cal executar `npm run seed:skier` (millor després de canviar-hi els `resortId` per `_id`).
- ⏳ Pistes: quan es faci, també amb l'`_id`.

---

## Mòdul 2 · Estacions (`resorts`)

Codi del mòbil afectat: `snownow-mobile/src/api/resorts.ts`.

### 1. Pistes per color de dificultat: camp `slopes` ⏳

Decidit amb l'equip: la dificultat va pels colors de pista (verda, blava, vermella, negra).
L'app suposa que cada estació porta **quantes pistes té de cada color**:

```json
"slopes": { "green": 12, "blue": 20, "red": 16, "black": 5 }
```

- Claus en anglès i sempre les quatre (amb `0` si no n'hi ha cap).
- L'app mostra un punt de color amb el número al costat.

### 2. Tipus de neu: camp `snowType` ⏳

```json
"snowType": "powder"
```

Valors possibles: `"powder"` (pols), `"packed"` (dura), `"spring"` (primavera), `"artificial"`.

### 3. Visibilitat: camp `visibility` ⏳

```json
"visibility": "good"
```

Valors possibles: `"good"`, `"moderate"`, `"poor"`.

### 4. Filtre per dificultat a la cerca: paràmetre `difficulty` ⏳

```
GET /api/resorts/search?difficulty=red
```

- Valors: `green`, `blue`, `red`, `black` (un sol valor).
- Ha de tornar les estacions que tenen **almenys una pista** d'aquell color
  (per exemple `{ "slopes.red": { "$gt": 0 } }`).
- La resta de paràmetres i la resposta (`total`, `pages`, `data`...) igual que ara.

### 5. Detall d'una estació: `GET /api/resorts/:id` ⏳

```
GET /api/resorts/6aff0ca582d5ecf3fdfe5adb
```

Resposta:

```json
{ "success": true, "data": { "_id": "...", "name": "La Molina", "...": "mateixos camps que a la cerca" } }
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
  "slopes": { "green": 12, "blue": 20, "red": 16, "black": 5 },
  "snowType": "packed",
  "visibility": "good"
}
```

Els valors de `slopes`, `snowType`, `visibility` i `services` d'aquest exemple són inventats.

### 7b. Cerca amb paraules a mitges ⏳

Ara la cerca (`$text`) només troba **paraules senceres**: `q=Grandvalira` troba l'estació, però
`q=Grand`, `q=Grandvalir` o `q=Grand Valira` no troben res. Com que l'app busca mentre l'usuari
escriu, sembla que la cerca no funcioni.

L'app suposa que la mateixa ruta `GET /api/resorts/search?q=...` també troba coincidències
parcials del **nom**, sense distingir majúscules ni accents. Una manera de fer-ho sense perdre
l'índex de text: si `$text` no troba res, tornar a buscar amb
`{ name: { $regex: <text escapat>, $options: "i" } }`. La resposta, igual que ara.

### Pendent de confirmar

- **`skiAreaKm`**: l'app el mostra com a quilòmetres de pistes ("71 km"). Si el camp canvia
  de nom o d'unitat, aviseu.
- **Comparador**: l'equip el farà al backend. Quan sapigueu la ruta, passeu-la i l'app la farà servir.

---

## Mòdul 4 · Lloguer (`rental_inventory`) ✅

Fet a la PR #6. L'app ja fa servir exactament aquest format (`snownow-mobile/src/api/rentals.ts`).

### 7. Atributs de cada peça ✅

`brand` i `model` a totes les peces, més un atribut segons la categoria:
`skis` i `snowboard` → `lengthCm`, `boots` → `sizeEU`, `helmet` → `size` (`"S"`, `"M"`, `"L"`).
L'app mostra "Demo Pista 150 · 150 cm · Per a alçada de 145 a 170 cm".

### 8. Resposta de reservar i anul·lar ✅

La peça ve **plana**, al costat de `itemId` (no dins d'un camp `item`):

```json
{
  "itemId": "...", "resortId": "...", "category": "skis",
  "name": "...", "fit": { "min": 145, "max": 170 }, "attributes": { "brand": "Demo", "model": "Pista 150", "lengthCm": 150 },
  "reservation": { "_id": "uuid", "skierId": "skier_001", "startDate": "...", "endDate": "...", "status": "confirmed", "...": "..." }
}
```

### 9. Reserves d'un esquiador ✅

`GET /api/rentals/reservations/:skierId` → llista amb el format del punt 8, incloses les
anul·lades. L'app demana `limit=100` i mostra només les `confirmed`.

### Pendent

- ⏳ **Material a la base de dades**: ara només La Molina té material (les 8 peces de prova).
  Baqueira Beret, Grandvalira, Masella i Vall de Núria tenen 0 peces, segurament perquè es
  van crear després d'executar el seed. Cal tornar a executar `npm run seed:rental`
  (no duplica res: només afegeix el que falta).

---

## Mòdul 1 · Pistes en temps real (WebSockets) ⏳

La pantalla de Pistes de l'app **ja està feta** amb aquest contracte
(`snownow-mobile/src/api/slopes.ts` i `src/hooks/useSlopesLive.ts`). Mentre `GET /api/slopes`
respongui 404, l'app mostra "Encara no disponible".

### 10. Document de `slopes_and_lifts` ⏳

Pistes i remuntadors a la mateixa col·lecció, distingits per `type`:

```json
{ "_id": "...", "resortId": "6aff0ca582d5ecf3fdfe5adb", "type": "slope", "name": "Pista Llarga",
  "difficulty": "red", "status": "open", "updatedAt": "2026-11-30T09:15:00.000Z" }

{ "_id": "...", "resortId": "6aff0ca582d5ecf3fdfe5adb", "type": "lift", "name": "Telecabina Cadí",
  "waitMinutes": 5, "status": "open", "updatedAt": "2026-11-30T09:15:00.000Z" }
```

- `type`: `"slope"` (pista) o `"lift"` (remuntador).
- `status`: `"open"` o `"closed"`.
- `difficulty` (només pistes): `"green"`, `"blue"`, `"red"`, `"black"`, igual que a Estacions.
- `waitMinutes` (només remuntadors): minuts de cua, un número.
- `resortId`: l'`_id` de MongoDB de l'estació.

### 11. Estat inicial: `GET /api/slopes?resortId=...` ⏳

`{ "success": true, "data": [ ...documents del punt 10... ] }`, totes les pistes i
remuntadors de l'estació. Si l'estació no en té, `data: []` (no un 404).

### 12. Canvis en directe: WebSocket `ws://<IP>:5000/ws/slopes` ⏳

- **WebSocket estàndard** (llibreria `ws` al backend, al mateix port que Express), no Socket.IO.
  React Native ja porta WebSocket i així no cal instal·lar res al mòbil.
- Cada canvi que detecti el **Change Stream** de `slopes_and_lifts` s'envia a tots els
  clients connectats com a:

```json
{ "type": "slope.updated", "data": { "...": "el document sencer actualitzat (punt 10)" } }
```

- `data` ha de ser el **document sencer** (amb `fullDocument: "updateLookup"` al Change Stream),
  no només els camps canviats. L'app el substitueix pel que tenia, o l'afegeix si és nou.
- L'app ignora els missatges d'altres estacions (compara `resortId`), així que el backend
  pot enviar-los tots a tothom.
- Si la connexió cau, l'app es reconnecta sola i torna a demanar l'estat inicial.

### 13. Tauler d'administració ⏳ (encara no a l'app)

Per obrir/tancar pistes o canviar la cua, l'app suposarà
`PATCH /api/slopes/:id` amb `{ "status": "closed" }` o `{ "waitMinutes": 10 }`,
que retorna el document actualitzat. El canvi arribarà a tots els mòbils pel WebSocket.
