# Suposicions de l'app mòbil sobre l'API

L'app mòbil ja fa servir aquests camps i rutes, però **encara no existeixen al backend**.
Si el backend els fa exactament així, l'app funcionarà sense tocar res. Si decidiu un altre
nom o format, aviseu i s'adapta l'app.

Mentre no hi siguin, l'app funciona igual: els camps que falten no es mostren i els filtres
que el backend no coneix s'ignoren.

Codi del mòbil afectat: `snownow-mobile/src/api/resorts.ts`.

---

## Mòdul 2 · Estacions (`resorts`)

### 1. Pistes per color de dificultat: camp `slopes`

Decidit amb l'equip: la dificultat va pels colors de pista (verda, blava, vermella, negra).
L'app suposa que cada estació porta **quantes pistes té de cada color**:

```json
"slopes": { "green": 12, "blue": 20, "red": 16, "black": 5 }
```

- Claus en anglès i sempre les quatre (amb `0` si no n'hi ha cap).
- L'app mostra un punt de color amb el número al costat.

### 2. Tipus de neu: camp `snowType`

```json
"snowType": "powder"
```

Valors possibles: `"powder"` (pols), `"packed"` (dura), `"spring"` (primavera), `"artificial"`.

### 3. Visibilitat: camp `visibility`

```json
"visibility": "good"
```

Valors possibles: `"good"`, `"moderate"`, `"poor"`.

### 4. Filtre per dificultat a la cerca: paràmetre `difficulty`

```
GET /api/resorts/search?difficulty=red
```

- Valors: `green`, `blue`, `red`, `black` (un sol valor).
- Ha de tornar les estacions que tenen **almenys una pista** d'aquell color
  (per exemple `{ "slopes.red": { "$gt": 0 } }`).
- La resta de paràmetres i la resposta (`total`, `pages`, `data`...) igual que ara.

### 5. Detall d'una estació: `GET /api/resorts/:id`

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

### Pendent de confirmar

- **`skiAreaKm`**: l'app el mostra com a quilòmetres de pistes ("71 km"). Si el camp canvia
  de nom o d'unitat, aviseu.
- **Comparador**: l'equip el farà al backend. Quan sapigueu la ruta, passeu-la i l'app la farà servir.

---

## Per a tots · Esquiador de la demo

Encara no hi ha login. L'app fa servir sempre el mateix esquiador, el del seed del rànquing:

```json
{ "skierId": "skier_001", "skierName": "Marc Soler" }
```

- Aquest `skierId` és el que s'envia a les reserves de lloguer i el que es buscarà al rànquing.
- Cal que **tots els mòduls facin servir el mateix format de `skierId`** (`skier_001`, `skier_002`...).
- A l'app està en un sol fitxer (`snownow-mobile/src/session.ts`); quan hi hagi login només canvia això.

## Per a tots · Identificador d'estació

`resortId` a tots els mòduls (lloguer, sessions del rànquing, pistes) és **l'`_id` de MongoDB
de l'estació** de la col·lecció `resorts`, en text. Per exemple `"6aff0ca582d5ecf3fdfe5adb"`
per a La Molina. Ara mateix el seed del rànquing fa servir `"baqueira-beret"` i el material de
lloguer `"demo"`: amb aquests valors l'app no troba res a l'estació triada.

---

## Mòdul 4 · Lloguer (`rental_inventory`)

Codi del mòbil afectat: `snownow-mobile/src/api/rentals.ts`.

### 7. Atributs de cada peça: `attributes`

Totes les peces porten `brand` i `model`, i un atribut més segons la categoria:

| Categoria | Atribut extra | Exemple |
|---|---|---|
| `skis` | `lengthCm` (número) | `160` |
| `snowboard` | `lengthCm` (número) | `155` |
| `boots` | `sizeEU` (número) | `42` |
| `helmet` | `size` (text: `"S"`, `"M"` o `"L"`) | `"M"` |

```json
{
  "_id": "6b01...",
  "resortId": "6aff0ca582d5ecf3fdfe5adb",
  "name": "Esquís Rossignol Experience 160",
  "category": "skis",
  "fit": { "min": 155, "max": 175 },
  "attributes": { "brand": "Rossignol", "model": "Experience 82", "lengthCm": 160 }
}
```

L'app mostra "Rossignol Experience 82 · 160 cm · Per a alçada de 155 a 175 cm".
Si no hi ha `brand`/`model`, mostra el `name`.

### 8. Resposta de la reserva amb la peça sencera: camp `item`

`POST /api/rentals/reservations` (i també el `DELETE` i la llista del punt 9) retornen el
mateix que ara **més** un camp `item` amb la peça assignada, amb els mateixos camps que el catàleg:

```json
{
  "success": true,
  "data": {
    "itemId": "6b01...",
    "resortId": "6aff0ca582d5ecf3fdfe5adb",
    "category": "skis",
    "reservation": {
      "_id": "3f2c...uuid",
      "skierId": "skier_001",
      "measurement": 170,
      "startDate": "2026-11-27T00:00:00.000Z",
      "endDate": "2026-11-29T00:00:00.000Z",
      "status": "confirmed",
      "createdAt": "2026-11-26T10:00:00.000Z"
    },
    "item": { "_id": "6b01...", "name": "...", "category": "skis", "fit": { "min": 155, "max": 175 }, "attributes": { "brand": "Rossignol", "model": "Experience 82", "lengthCm": 160 } }
  }
}
```

### 9. Reserves d'un esquiador: `GET /api/rentals/reservations/skier/:skierId`

```
GET /api/rentals/reservations/skier/skier_001
```

- Porta `skier/` al davant perquè no es confongui amb `DELETE /api/rentals/reservations/:id`.
- Retorna una **llista** d'elements amb el mateix format que el `data` del punt 8 (amb `item`).
- Ha d'incloure també les anul·lades (`status: "cancelled"`); l'app ja les filtra.
- Si l'esquiador no té reserves: `{ "success": true, "data": [] }` (no un 404).

Mentre aquesta ruta no existeixi, l'app mostra "La llista de reserves encara no està
disponible al servidor" i la resta de la pantalla funciona.

### Com envia la reserva l'app (ja funciona amb el backend actual)

```json
{
  "resortId": "6aff0ca582d5ecf3fdfe5adb",
  "skierId": "skier_001",
  "category": "skis",
  "measurements": { "heightCm": 170 },
  "startDate": "2026-11-27",
  "endDate": "2026-11-29"
}
```

`endDate` és el dia de retorn (exclusiu), tal com ja fa el backend.

---

## Mòdul 1 · Pistes en temps real (WebSockets)

L'app encara no té aquesta pantalla, però per començar amb bon peu suposarà això:

- **WebSocket estàndard** (llibreria `ws` al backend, al mateix port que Express), no Socket.IO.
  React Native ja porta WebSocket i així no cal instal·lar res al mòbil.
- Adreça: `ws://<IP>:5000/ws/slopes`
- Cada canvi d'una pista o remuntador envia un missatge JSON:

```json
{ "type": "slope.updated", "data": { "_id": "...", "resortId": "6aff0ca582d5ecf3fdfe5adb", "...": "el document sencer de slopes_and_lifts" } }
```

- Per carregar l'estat inicial, una ruta REST normal: `GET /api/slopes?resortId=...`, que
  retorna `{ "success": true, "data": [ ...pistes i remuntadors... ] }`.

Els camps de cada pista/remuntador els concretarem quan es faci la pantalla.
