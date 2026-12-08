# Guió de la presentació de SnowNow

**45 min de presentació + 15 min de preguntes.** Segueix les tres parts que demana el professor:

1. **La idea i el producte** (vendre'l, amb maqueta).
2. **La tecnologia: MongoDB** (la part més llarga i on s'avalua més).
3. **La implementació i la demo en directe** (el codi per sobre i, sobretot, la demo **en viu**,
   no pot ser gravada).

I com a bonus, idees interessants per continuar.

Aquest document diu **què es fa, en quin ordre i qui ho fa**. El text que diu cadascú el porta
cada integrant al seu propi guió. Els temps són orientatius.

---

## Visió general

| # | Bloc | Qui | Temps |
|---|---|---|---|
| 1 | La idea i el producte (amb maqueta) | Integrant 5 | 7 min |
| 2.1 | Què és MongoDB: el model de documents | Integrant 2 | 3,5 min |
| 2.2 | Relacional o no relacional? El mateix cas en SQL i en MongoDB | Integrant 4 | 4,5 min |
| 2.3 | Punts forts i punts febles de MongoDB | Integrant 3 | 4 min |
| 2.4 | Per què no un altre SGBD? | Integrant 1 | 4 min |
| 2.5 | Facilitats i adversitats al nostre projecte (1 min cadascú) | Integrants 1, 2, 3 i 4 | 4 min |
| 3.1 | Com està fet: estructura del codi, idees principals i Docker | Integrant 5 | 4 min |
| 3.2 | Demo en directe: Estacions (mòdul 2) | Integrant 2 | 3 min |
| 3.3 | Demo en directe: Pistes en temps real (mòdul 1) | Integrant 1 | 3,5 min |
| 3.4 | Demo en directe: Rànquing i GPS (mòdul 3) | Integrant 3 | 3 min |
| 3.5 | Demo en directe: Lloguer (mòdul 4) | Integrant 4 | 3 min |
| 4 | Bonus: idees interessants i tancament | Integrant 5 | 1,5 min |
| | **Total** | | **45 min** |

Cadascú parla uns 8-9 minuts. L'Integrant 5 en té més perquè obre, tanca i explica l'app, però
durant les demos només porta el mòbil.

**Fil conductor:** la tecnologia (part 2) es presenta **amb exemples del nostre projecte**, i a la
demo (part 3) cadascú ensenya en viu el que ha explicat abans. Així la part 3 "demostra" la part 2.

---

## 0. Preparació

### Una setmana abans

- [ ] **Assaig general amb cronòmetre**, amb el mòbil i el projector (si pot ser, a la mateixa aula).
- [ ] Diapositives acabades (cada integrant fa les del seu bloc amb la plantilla comuna).
- [ ] Tipus de neu (`snowType`) a les estacions i serveis a La Molina (Integrant 2): ara cap
      estació té `snowType` i La Molina no té `services`, i per això no surten al detall ni al
      comparador.

### El dia abans

- [ ] Dades a Atlas: `seed:slopes`, `seed:skier` i `seed:rental` (ja fets; només comprovar-ho).
- [ ] Totes les pistes **obertes** (des de `/operari`), perquè el tancament en directe es vegi bé.
- [ ] Cap reserva de prova de `skier_001` que pugui bloquejar la reserva en directe.

### 30 minuts abans

- [ ] Backend engegat: `docker compose up --build backend` (o `cd snownow-backend && npm run dev`).
- [ ] Navegador amb **http://<IP>:5000/operari** obert (per tancar pistes en directe).
- [ ] Terminal a part amb `cd snownow-backend && npm run simulate:queues -- "La Molina"`
      (cues que es mouen soles; `p` salta a l'hora punta).
- [ ] Mòbil i ordinador a la **mateixa Wi-Fi** i ordinador amb **internet** (la visibilitat ve
      d'Open-Meteo).
- [ ] `cd snownow-mobile && npm start` (posa sol la IP al `.env`) i l'app oberta a Expo Go amb
      sessió iniciada com a **Marc Soler**.
- [ ] Mòbil en **No molestar**, brillantor alta i pantalla duplicada al projector.
- [ ] Pestanya amb **MongoDB Atlas** oberta (per ensenyar documents reals a la part 2) i l'editor
      amb els fitxers que s'ensenyaran a la part 3.

### Pla B (la demo ha de ser en viu: res de vídeos)

- **Si la Wi-Fi de la uni no deixa connectar el mòbil amb l'ordinador:** compartir dades des del
  mòbil i connectar-hi l'ordinador (provat abans!).
- **Si falla el mòbil:** un segon mòbil amb Expo Go ja preparat (el d'un altre integrant).
- **Si un bloc de la demo falla:** es continua amb el següent i s'hi torna al final, abans del
  tancament.

---

## Part 1 · La idea i el producte (7 min) · Integrant 5

**Objectiu:** que el tribunal entengui el producte i vegi que és una bona idea.

- **El problema:** el dia d'esquí està repartit en moltes eines (web de l'estació, pantalles de
  cues, botiga de lloguer, apps de GPS) i l'estació també ho gestiona per separat.
- **La solució, SnowNow:** una sola app per a l'esquiador connectada **en directe** amb l'estació.
- **Per a qui:** l'esquiador (troba estació, sap què està obert, reserva, competeix) i l'estació
  (l'operari tanca una pista i tothom ho sap al moment).
- **El producte mínim però complet:** 4 mòduls + login, tots funcionant amb dades reals
  (pistes d'OpenStreetMap, visibilitat d'Open-Meteo).
- **Maqueta:** "Un dia a la neu amb SnowNow" (el recorregut de l'esquiador hora a hora) i les
  pantalles de l'app en marcs de mòbil.
- **Per què és bona idea:** avantatges per a l'esquiador i per a l'estació, i com es podria
  finançar.
- Passa a la part 2: "Per fer tot això necessitàvem una base de dades molt concreta."

---

## Part 2 · La tecnologia: MongoDB (20 min)

### 2.1 Què és MongoDB: el model de documents (3,5 min) · Integrant 2

- SGBD **no relacional orientat a documents**: dades en documents JSON (BSON), agrupats en
  col·leccions, sense esquema fix.
- Equivalències amb el relacional: base de dades → base de dades, taula → col·lecció,
  fila → document, columna → camp, JOIN → document incrustat o `$lookup`.
- Ensenyar **un document real** a Atlas: una estació (`resorts`) amb `altitudeMeters` incrustat.
- Índexs (de text, geoespacials, únics), *Aggregation Framework*, *replica set*, *sharding*.
- MongoDB Atlas: el servei al núvol que fem servir (M0 gratuït, replica set de 3 nodes).
- Les nostres **5 col·leccions** i com es connecten (`resortId` i `skierId`).

### 2.2 Relacional o no relacional? (4,5 min) · Integrant 4

El mateix cas resolt de les dues maneres: **l'inventari de lloguer**.

- **En SQL:** o una taula amb moltes columnes buides (`lengthCm`, `sizeEU`, `size`...), o una
  taula per tipus de material, o una taula clau-valor (EAV) difícil de consultar. Les reserves en
  una altra taula, amb JOIN.
- **En MongoDB:** cada peça porta els seus `attributes` i les seves `reservations` a dins.
  Ensenyar dos documents reals (uns esquís i unes botes).
- Comparativa: esquema rígid vs flexible, JOIN vs incrustar, escalat vertical vs horitzontal,
  transaccions ACID (MongoDB també en té des de la 4.0, però s'intenta no necessitar-les).
- **Conclusió:** cap dels dos és "millor"; el relacional guanya amb dades molt relacionades i
  estables, i MongoDB amb dades variades, GPS i temps real, que és el nostre cas.

### 2.3 Punts forts i punts febles (4 min) · Integrant 3

| Punts forts | Punts febles |
|---|---|
| Esquema flexible: canviar el model sense migracions | Sense claus foranes: la coherència entre col·leccions és responsabilitat nostra |
| Dades GeoJSON i índexs `2dsphere` de sèrie | Relacions complexes (molts JOINs) costen més (`$lookup`) |
| *Aggregation Framework* molt potent | Dades duplicades si s'incrusta massa |
| *Change Streams*: temps real sense preguntar cada segon | Límit de 16 MB per document (compte amb les trajectòries GPS) |
| Escalat horitzontal (*sharding*) i alta disponibilitat (*replica set*) | Gasta més memòria i disc que un SQL equivalent |
| JSON a tot arreu: app, API i base de dades parlen igual | Cerca de text limitada (paraules senceres) si no fas servir Atlas Search |
| Atlas: núvol gratuït per començar | Llicència SSPL (no és programari lliure "clàssic") |

### 2.4 Per què no un altre SGBD? (4 min) · Integrant 1

| SGBD | Per a què és bo | Per què no per a SnowNow |
|---|---|---|
| **PostgreSQL** (+ PostGIS + JSONB) | Molt complet: geo, JSON i transaccions | Era viable, però el temps real (`LISTEN/NOTIFY`) i l'inventari variable són menys naturals; volíem aprofitar el model de documents |
| **Firebase Firestore** | Temps real molt fàcil | Consultes i agregacions limitades, geo poc potent i lligat a Google |
| **Cassandra** | Moltíssimes escriptures (telemetria) | Cada consulta s'ha de dissenyar abans; sense agregacions ni geo |
| **Redis** | Memòria: cues, cache, missatges | No és bona base de dades principal per a dades complexes |
| **Neo4j** | Grafs: rutes entre pistes | Només resoldria una part del projecte |

**Conclusió:** MongoDB és l'únic que cobreix **els quatre mòduls amb una sola base de dades**.

### 2.5 Facilitats i adversitats al nostre projecte (4 min) · Integrants 1, 2, 3 i 4

Una diapositiva per mòdul: **què ens ha facilitat MongoDB i què ens ha costat**. Cadascú hi posa
la seva experiència real. Propostes per començar:

| Mòdul | Ens ha facilitat | Ens ha costat |
|---|---|---|
| 1 · Pistes | Change Streams: temps real sense *polling*; traçats de pistes d'OpenStreetMap en GeoJSON | Els Change Streams necessiten *replica set*: no funcionen amb un Mongo local simple, per això Atlas |
| 2 · Estacions | `$facet`: total i pàgina en una consulta; índex de text en una línia | `$text` només troba paraules senceres (vam afegir una cerca per expressió regular); les pistes per color són a una altra col·lecció, sense JOIN directe |
| 3 · Rànquing | `$near` i `$geoIntersects` de sèrie; rànquing amb una canonada d'agregació | Ordre de les coordenades (`[longitud, latitud]`); trajectòries llargues i límit de mida del document |
| 4 · Lloguer | Atributs diferents per peça sense canviar l'esquema; `findOneAndUpdate` atòmic | Sense claus foranes ni esquema obligatori: validació a Mongoose; consultes de dates solapades dins d'arrays |

---

## Part 3 · La implementació i la demo en directe (16,5 min)

### 3.1 Com està fet (4 min) · Integrant 5

- **Arquitectura:** app (React Native + Expo) → API Express (REST + WebSocket) → MongoDB Atlas.
- **Estructura del repositori:** `snownow-backend` (models, rutes, serveis, seeds, pàgines web),
  `snownow-mobile` (pantalles, capa d'API, temps real, tema), `docker/` i `docs/`.
- **Idees principals:** una ruta d'API per mòdul (`/api/resorts`, `/api/slopes`...), el temps real
  per WebSocket, i l'app feta **abans** que el backend gràcies a un contracte acordat
  (`suposicions-api.md`).
- **Docker:** el backend s'engega amb una sola ordre; les contrasenyes no entren a la imatge.
- **En viu (30 s):** obrir l'app, iniciar sessió com a Marc Soler i canviar a mode fosc.

**A cada demo, cadascú ensenya un moment l'editor amb el fitxer on està implementat (la ruta o
la consulta) i diu quina característica de MongoDB fa servir.** L'Integrant 5 porta el mòbil.

### 3.2 Estacions · Mòdul 2 (3 min) · Integrant 2

1. Pestanya **Estacions**: escriure només "Grand" → ja surt **Grandvalira**.
2. Esborrar la cerca, filtre **Vermella** i **+50 km** → de 5 estacions en queden 4.
3. Tocar una estació → **detall** amb km, cotes, pistes per color, remuntadors i visibilitat.
4. **Comparar estacions** → seleccionar-ne dues → **Comparar**.

**On és:** `snownow-backend/src/routes/resortRoutes.ts` (`$text` + expressió regular, `$facet`,
`$group` sobre `slopes_and_lifts`).

### 3.3 Pistes en temps real · Mòdul 1 (3,5 min) · Integrant 1

1. Pestanya **Pistes** → La Molina, punt verd **"En directe"**; les cues es mouen soles.
2. **El moment clau:** a **/operari**, al projector, tancar una pista → **al mòbil canvia a
   "Tancada" sol**, sense refrescar.
3. **Mapa 3D** a l'app: la mateixa estació en 3D, també en directe.

**On és:** el Change Stream i el WebSocket al backend (`/ws/slopes`), `/api/slopes/summary` amb
`$facet`, índex `2dsphere` als traçats.

### 3.4 Rànquing i GPS · Mòdul 3 (3 min) · Integrant 3

1. Pestanya **Rànquing**: **Velocitat → Distància → Desnivell**, filtrar per estació i
   **Avui/Històric**.
2. **Baixades**: estadístiques de Marc Soler i una baixada sobre el **mapa 3D**.
3. **A prop ($near)**: esquiadors que han començat a prop de Baqueira.

**On és:** les rutes de `skier_sessions` (`$group`, `$sort`, `$near`, `$geoIntersects`) i les
trajectòries en GeoJSON (`LineString`).

### 3.5 Lloguer · Mòdul 4 (3 min) · Integrant 4

1. Pestanya **Lloguer** → **Esquís**: peces amb atributs diferents.
2. **Reserva esquís** → alçada **170 cm**, demà, 2 dies → **"T'hem assignat: …"**.
3. **Les meves reserves** → **Anul·la**.
4. (Si hi ha temps) Repetir amb les mateixes dates per ensenyar que n'assigna una altra o que no
   en queda cap.

**On és:** la ruta de reserva amb `findOneAndUpdate` (talla + dates sense solapar + `$push` en
una sola operació) i l'índex únic parcial.

---

## 4. Bonus i tancament (1,5 min) · Integrant 5

- **Idees interessants per continuar** (amb la tecnologia que encaixaria):
  - Notificacions quan tanquen una pista o la cua és curta (Change Streams + notificacions push).
  - Cerca amb errors d'escriptura amb **Atlas Search**.
  - Telemetria a gran escala amb **col·leccions de sèries temporals** i *sharding* per estació.
  - Rutes recomanades entre pistes segons el nivell (un graf sobre els traçats).
- Resum en una frase i **gràcies**.

---

## 5. Preguntes (15 min)

Cadascú respon les del seu tema. Si ningú sap què dir, l'Integrant 5 dona pas a qui toqui.

| Si pregunten sobre... | Respon |
|---|---|
| La idea, l'app, el codi en general, Docker, com hem treballat | Integrant 5 |
| Model de documents, índex de text, agregacions, cerca | Integrant 2 |
| Relacional vs no relacional, transaccions, atomicitat | Integrant 4 |
| Geoespacial, rendiment, límits de MongoDB | Integrant 3 |
| Altres SGBD, replica set, Change Streams, Atlas | Integrant 1 |
