# Guió de la demo de SnowNow

Ordre de la presentació. Cada bloc diu **què s'ensenya a l'app**, **quina característica de
MongoDB hi ha al darrere** (que és el que avalua l'assignatura) i **qui ho explica**. El que diu
cadascú al seu bloc ho porta cada integrant al seu propi guió. Els temps són orientatius
(≈ 13 min en total).

---

## 0. Abans de començar (el dia abans i 15 min abans)

**Dades a la base de dades (Atlas):**

- [x] `npm run seed:slopes` → pistes i remuntadors reals d'OpenStreetMap (mòdul 1).
- [x] `npm run seed:skier` → sessions amb trajectòries i rànquing (mòdul 3).
- [x] `npm run seed:rental` → material a les 5 estacions (mòdul 4).
- [ ] Tipus de neu (`snowType`) a les estacions i serveis a La Molina (Integrant 2): ara cap
      estació té `snowType` i La Molina no té `services`, així que al detall i al comparador no
      surten. La visibilitat no cal preparar-la: arriba en directe d'Open-Meteo.
- [ ] Totes les pistes **obertes** abans de començar (des de `/operari`), perquè el tancament en
      directe es vegi bé.
- [ ] Cap reserva de prova de `skier_001` que pugui bloquejar la reserva en directe.

**Ordinador i mòbil:**

- [ ] Backend engegat: `cd snownow-backend && npm run dev` (o `docker compose up --build backend`).
- [ ] Navegador amb **http://<IP>:5000/operari** obert (per tancar pistes en directe).
- [ ] Terminal a part amb `cd snownow-backend && npm run simulate:queues -- "La Molina"`
      (cues que es mouen soles; `p` salta a l'hora punta).
- [ ] Mòbil i ordinador a la **mateixa Wi-Fi**. Si la xarxa de la uni bloqueja connexions entre
      dispositius: compartir dades del mòbil i connectar-hi l'ordinador.
- [ ] Ordinador amb **internet** (la visibilitat de les estacions es demana a Open-Meteo).
- [ ] `cd snownow-mobile && npm start` (posa sol la IP del Wi-Fi al `.env`) i l'app oberta a
      Expo Go, amb sessió iniciada com a **Marc Soler** (compte demo, 1 clic a la pantalla de
      Login).
- [ ] Mòbil en **mode No molestar** i brillantor alta; duplicar la pantalla al projector
      (AirPlay / QuickTime al Mac / cable).
- [ ] Una pestanya del navegador amb MongoDB Atlas oberta, per ensenyar les col·leccions.

**Pla B:** un vídeo curt gravat de l'app funcionant, per si falla la xarxa.

---

## 1. Introducció (1,5 min) · Integrant 5 (frontend i coordinació)

- El problema: avui l'esquiador ho té tot separat (pistes, cues, lloguer, estadístiques).
  SnowNow ho ajunta en una sola app connectada en directe amb l'estació.
- Per què MongoDB, un motiu per mòdul: esquema flexible (lloguer), GeoJSON i `2dsphere`
  (GPS i pistes), *Aggregation Framework* (rànquing i resums) i *Change Streams* (temps real).
- Arquitectura: app React Native (Expo) → API Express (REST + WebSocket) → MongoDB Atlas
  (replica set), amb 5 col·leccions.
- Passa la paraula a l'Integrant 2.

## 2. Estacions · Mòdul 2 (2,5 min) · Integrant 2

**A l'app:**

1. Pestanya **Estacions**: escriure només "Grand" → ja surt **Grandvalira** (cerca amb paraules
   a mitges).
2. Esborrar la cerca, filtre **Vermella** i **+50 km** → de 5 estacions en queden 4 (surt Vall
   de Núria).
3. Tocar una estació → **detall** amb km, cotes, pistes per color, remuntadors amb la cua i
   visibilitat.
4. Tornar a la llista, prémer **Comparar estacions**, seleccionar-ne dues i **Comparar**:
   superfície, altitud, pistes per color, visibilitat i serveis, una al costat de l'altra.

**MongoDB al darrere:** índex de **text** (`$text`, ordenat per `textScore`) i, si no troba la
paraula sencera, una cerca per expressió regular al nom; filtres combinats i `$facet` per tenir
el total i la pàgina en una sola consulta. Les **pistes per color** i el filtre de dificultat
surten d'una agregació (`$group`) sobre `slopes_and_lifts`, la col·lecció del mòdul 1: els
mòduls comparteixen dades.

## 3. Pistes en temps real · Mòdul 1 (2 min) · Integrant 1

**A l'app:** pestanya **Pistes** → La Molina, punt verd **"En directe"**: pistes reals
(d'OpenStreetMap) per color i remuntadors amb la cua, que es mou sola amb el simulador.

**El moment clau:** a **/operari**, al projector, tancar una pista →
**al mòbil canvia a "Tancada" sol**, sense refrescar. Després, **"Mapa 3D"** a l'app: la mateixa
estació en 3D, amb els colors de les pistes i les cues, també en directe.

**MongoDB al darrere:** **Change Streams** sobre `slopes_and_lifts` (cal replica set; per això
Atlas) → el backend ho envia per **WebSocket** a tots els mòbils; índex **`2dsphere`** sobre el
traçat de cada pista; `/api/slopes/summary` amb una agregació `$facet`.

## 4. Rànquing i telemetria · Mòdul 3 (2,5 min) · Integrant 3

**A l'app:**

1. Pestanya **Rànquing**: canviar **Velocitat → Distància → Desnivell** (la mateixa canonada
   d'agregació reordena per un altre camp) i filtrar per estació i **Avui/Històric**.
2. **Baixades**: les estadístiques de Marc Soler i una baixada sobre el **mapa 3D**.
3. **A prop ($near)**: esquiadors que han començat a prop de Baqueira.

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

## 6. Tancament (1,5 min) · Integrant 5

- Coses de l'app que comparteixen tots els mòduls: mode **clar/fosc** (botó de dalt) i **login**
  amb comptes demo i mode convidat (un sol `skierId` per a tots els mòduls).
- Com hem treballat en paral·lel: primer vam acordar què havia de rebre l'app de cada mòdul
  (`snownow-mobile/docs/suposicions-api.md`), i així app i backend es feien alhora.
- Desplegament amb **Docker**: `docker compose up --build backend`; el `.env` no entra a la imatge.
- Què faríem després: dades reals d'obertura de les estacions, notificacions (pista tancada, cua
  curta) i publicar l'app a les botigues en lloc de fer servir Expo Go.
- Gràcies i torn de preguntes.

---

## Repartiment ràpid

| Bloc | Qui | Temps |
|---|---|---|
| Introducció | Integrant 5 | 1,5 min |
| Estacions (mòdul 2) | Integrant 2 | 2,5 min |
| Pistes en temps real (mòdul 1) | Integrant 1 | 2 min |
| Rànquing (mòdul 3) | Integrant 3 | 2,5 min |
| Lloguer (mòdul 4) | Integrant 4 | 2,5 min |
| Tancament i preguntes | Integrant 5 | 1,5 min |

**Durant tota la demo, l'Integrant 5 porta el mòbil** (duplicat al projector), així ningú ha de
canviar de dispositiu, i té a punt el vídeo del pla B.

L'ordre segueix el dia d'un esquiador: tria estació, mira com estan les pistes, esquia i competeix
al rànquing, i reserva material per a la propera sortida. El **temps real** va segon, ben aviat:
si falla, encara hi ha temps per tornar-hi abans del tancament.
