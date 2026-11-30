# Guió de la demo de SnowNow

Proposta d'ordre per a la presentació. Cada bloc diu **què s'ensenya a l'app**, **quina
característica de MongoDB hi ha al darrere** (que és el que avalua l'assignatura) i **qui ho
explica**. Els temps són orientatius (≈ 12 min en total).

---

## 0. Abans de començar (el dia abans i 15 min abans)

**Dades a la base de dades (Atlas):**

- [ ] Estacions amb `slopes`, `snowType`, `visibility` i `services` (mòdul 2).
- [ ] `npm run seed:rental` → material a **totes** les estacions (mòdul 4).
- [ ] `npm run seed:skier` amb els `resortId` canviats a `_id` → hi ha rànquing (mòdul 3).
- [ ] Pistes i remuntadors a `slopes_and_lifts` (mòdul 1).
- [ ] Cap reserva de prova de `skier_001` que pugui bloquejar la reserva en directe.

**Ordinador i mòbil:**

- [ ] Backend engegat: `cd snownow-backend && npm run dev` (o `docker compose up backend`).
- [ ] `snownow-mobile/.env` amb la **IP de l'ordinador a la xarxa del lloc** (`ipconfig` → Wi-Fi).
- [ ] Mòbil i ordinador a la **mateixa Wi-Fi**. Si la xarxa de la uni bloqueja connexions entre
      dispositius: compartir dades del mòbil i connectar-hi l'ordinador.
- [ ] `cd snownow-mobile && npx expo start --clear` i l'app oberta a Expo Go.
- [ ] Mòbil en **mode No molestar** i brillantor alta; duplicar la pantalla al projector
      (AirPlay / QuickTime al Mac / cable).
- [ ] Una pestanya del navegador amb MongoDB Atlas oberta, per ensenyar les col·leccions.

**Pla B:** un vídeo curt gravat de l'app funcionant, per si falla la xarxa.

---

## 1. Introducció (1 min) · Integrant 5 (frontend i coordinació)

- Què és SnowNow: l'app de l'esquiador i la gestió de l'estació en un sol lloc.
- Per què MongoDB: esquema flexible, consultes geoespacials, agregacions i temps real.
- Arquitectura: app React Native (Expo) → API Express → MongoDB Atlas (replica set).

## 2. Estacions · Mòdul 2 (2 min) · Integrant 2

**A l'app:**

1. Pestanya **Estacions**: escriure "Grandvalira" → surt al moment.
2. Filtre **Vermella** i **+50 km** → la llista es redueix.
3. Tocar una estació → **detall** amb pistes per color, cotes i serveis.

**MongoDB al darrere:** índex de **text** (`$text`, ordenat per `textScore`), filtres combinats i
`$facet` per tenir el total i la pàgina en una sola consulta (*Aggregation Framework*).

## 3. Pistes en temps real · Mòdul 1 (2 min) · Integrant 1

**A l'app:** pestanya **Pistes**, punt verd **"En directe"**.

**El moment clau:** des d'Atlas (o el tauler d'administració) tancar una pista →
**al mòbil canvia a "Tancada" sol**, sense refrescar.

**MongoDB al darrere:** **Change Streams** sobre `slopes_and_lifts` (cal replica set; per això
Atlas) → el backend ho envia per **WebSocket** a tots els mòbils.

## 4. Rànquing i telemetria · Mòdul 3 (2,5 min) · Integrant 3

**A l'app:**

1. Pestanya **Rànquing**: canviar **Velocitat → Distància → Desnivell** (la mateixa canonada
   d'agregació reordena per un altre camp).
2. **Les meves estadístiques** (`skier_001`) i la seva fila destacada amb "Tu".
3. **Esquiadors a prop** → "Baqueira (prova)" → 5 km → **Busca**.

**MongoDB al darrere:** *Aggregation Framework* (`$group`, `$sort`, `$project`) per al rànquing i
les estadístiques; índex **`2dsphere`** amb `$near` per als esquiadors a prop; trajectòries
**GeoJSON** (`LineString`).

## 5. Lloguer de material · Mòdul 4 (2,5 min) · Integrant 4

**A l'app:**

1. Pestanya **Lloguer** → categoria **Esquís** → el catàleg mostra peces amb atributs diferents
   (`lengthCm` als esquís, `sizeEU` a les botes, `size` als cascs).
2. **Reserva esquís** → alçada **170 cm**, demà, 2 dies → **"T'hem assignat: …"**.
3. Tornar → apareix a **Les meves reserves** → **Anul·la**.
4. (Opcional) Provar **175 cm** amb les mateixes dates per ensenyar que n'assigna una altra o que
   no en queda cap.

**MongoDB al darrere:** model **schema-free** (`attributes` diferent per categoria) i
assignació **atòmica** amb `findOneAndUpdate`: comprova la talla i que no hi hagi solapament de
dates i fa el `$push` de la reserva en una sola operació (no hi pot haver dobles reserves).

## 6. Tancament (1 min) · Integrant 5

- Mode **clar/fosc** (botó de dalt) i desplegament amb **Docker** (`docker compose up`).
- Què faríem després: login real, tauler d'administració complet, notificacions.
- Torn de preguntes.

---

## Repartiment ràpid

| Bloc | Qui | Temps |
|---|---|---|
| Introducció i tancament | Integrant 5 | 2 min |
| Estacions (mòdul 2) | Integrant 2 | 2 min |
| Pistes en temps real (mòdul 1) | Integrant 1 | 2 min |
| Rànquing (mòdul 3) | Integrant 3 | 2,5 min |
| Lloguer (mòdul 4) | Integrant 4 | 2,5 min |

L'ordre posa el **temps real** al principi perquè és el moment més vistós i, si falla, encara hi
ha temps per tornar-hi al final.
