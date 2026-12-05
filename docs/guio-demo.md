# Guió de la demo de SnowNow

Proposta d'ordre per a la presentació. Cada bloc diu **què s'ensenya a l'app**, **quina
característica de MongoDB hi ha al darrere** (que és el que avalua l'assignatura) i **qui ho
explica**. Els temps són orientatius (≈ 12 min en total).

---

## 0. Abans de començar (el dia abans i 15 min abans)

**Dades a la base de dades (Atlas):**

- [x] `npm run seed:slopes` → pistes i remuntadors reals d'OpenStreetMap (mòdul 1).
- [x] `npm run seed:skier` → sessions amb trajectòries i rànquing (mòdul 3).
- [x] `npm run seed:rental` → material a les 5 estacions (mòdul 4).
- [ ] Estacions amb `snowType` i `services` (mòdul 2, pendent; la visibilitat arriba d'Open-Meteo).
- [ ] Totes les pistes **obertes** abans de començar (des de `/operari`), perquè el tancament en
      directe es vegi bé.
- [ ] Cap reserva de prova de `skier_001` que pugui bloquejar la reserva en directe.

**Ordinador i mòbil:**

- [ ] Backend engegat: `cd snownow-backend && npm run dev` (o `docker compose up --build backend`).
- [ ] Navegador amb **http://<IP>:5000/operari** obert (per tancar pistes en directe).
- [ ] Terminal a part amb `cd snownow-backend && npm run simulate:queues -- "La Molina"`
      (cues que es mouen soles; `p` salta a l'hora punta).
- [ ] `snownow-mobile/.env` amb la **IP de l'ordinador a la xarxa del lloc** (`ipconfig` → Wi-Fi).
- [ ] Mòbil i ordinador a la **mateixa Wi-Fi**. Si la xarxa de la uni bloqueja connexions entre
      dispositius: compartir dades del mòbil i connectar-hi l'ordinador.
- [ ] `cd snownow-mobile && npx expo start --clear` i l'app oberta a Expo Go, amb sessió
      iniciada com a **Marc Soler** (compte demo, 1 clic a la pantalla de Login).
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
4. Tornar a la llista, prémer **Comparar estacions**, seleccionar-ne dues i comparar superfície,
   altitud, pistes per color, neu, visibilitat i serveis.

**MongoDB al darrere:** índex de **text** (`$text`, ordenat per `textScore`), filtres combinats i
`$facet` per tenir el total i la pàgina en una sola consulta (*Aggregation Framework*).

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

## 6. Tancament (1 min) · Integrant 5

- Mode **clar/fosc** (botó de dalt), **login** amb comptes demo i mode convidat, i desplegament
  amb **Docker** (`docker compose up --build backend`).
- Què faríem després: dades reals d'obertura de les estacions, comparador d'estacions,
  notificacions.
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
