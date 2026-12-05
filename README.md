# ❄️ SnowNow

> **Plataforma mòbil integral per a estacions d'esquí**  
> Projecte acadèmic per a l'assignatura de **Sistemes de Gestió de Bases de Dades (SGBD)**.

---

## 📌 1. Resum Executiu del Projecte

- **Nom del producte:** SnowNow (anteriorment SnowPulse 360).
- **Objectiu:** Crear una plataforma mòbil per a estacions d'esquí que unifiqui la gestió operativa en temps real amb l'experiència digital de l'esquiador.
- **Enfocament de l'equip:** El projecte integra 4 mòduls funcionals interconnectats (més un sistema transversal d'autenticació i `skierId` unificat) sobre una mateixa infraestructura no relacional per distribuir el treball equitativament entre els 5 integrants del grup.
- **Guió de presentació:** Veure [docs/guio-demo.md](docs/guio-demo.md).

---

## 🗄️ 2. SGBD Escollit i Justificació Tècnica

- **SGBD Escollit:** MongoDB (Sistema de Gestió de Bases de Dades Orientat a Documents / JSON) allotjat a **MongoDB Atlas (AWS - M0 Free Tier, Replica Set)** o en local mitjançant **Docker (`mongo:7.0`)**.
- **Justificació respecte al model relacional:**
  - **Flexibilitat d'Esquema (*Schema-Free*):** Permet emmagatzemar l'inventari de lloguer heterogeni (esquís, taules, botes, cascs) amb atributs propis i dinàmics sense taules intermèdies buides ni columnes nul·les.
  - **Consultes Geoespacials (`2dsphere`):** Permet indexar i consultar coordenades GPS (`Point`), traçats de pistes i trajectòries (`LineString`) en format GeoJSON amb operadors `$near` i `$geoIntersects`.
  - **Processament de Rànquings i Analítica (*Aggregation Framework*):** Permet calcular taules de classificació (*leaderboards*) diàries i històriques, resums d'estat de pistes (`/api/slopes/summary`), estadístiques d'esquiador i cerques paginades mitjançant canonades d'agregació (`$match`, `$group`, `$sort`, `$facet`).
  - **Actualitzacions en Temps Real (*Change Streams*):** Permet escoltar canvis d'estat a pistes i cues de remuntadors directament des del conjunt de rèpliques d'Atlas i notificar l'app mòbil i el mapa web per WebSocket sense sondeig continu (*polling*).

---

## 🚀 3. Estat Actual dels Mòduls (MVP)

| Mòdul | Estat | Resum del que hi ha implementat |
| :--- | :--- | :--- |
| **1. Estat de Pistes i Remuntadors (`slopes_and_lifts`)** | ✅ Complet | **Backend:** Model GeoJSON amb índex `2dsphere`; rutes `GET /api/slopes`, `GET /api/slopes/summary` (`$facet`), `GET /api/slopes/:id` i `PATCH /api/slopes/:id`; temps real amb **Change Streams** + WebSocket (`/ws/slopes`); panell web `/operari`, `/mapa` 3D i simulador de cues (`simulate:queues`).<br>**Mòbil:** Pestanya **Pistes** amb estat en directe, cues i botó de **Mapa 3D**. |
| **2. Cercador d'Estacions (`resorts`)** | ✅ Complet | **Backend:** `GET /api/resorts/search` amb índex `$text`, cerca parcial pel nom, filtres (incloent `difficulty`) i paginació (`$facet`); camps `slopes`, `snowType` i `visibility` ([resortVisibility.ts](snownow-backend/src/services/resortVisibility.ts)); `GET /api/resorts/:id` i `/api/resorts/compare`.<br>**Mòbil:** Pantalla de cerca amb *debounce*, filtres, detall (`estacio/[id]`) i comparador de dues estacions (`comparar.tsx`). |
| **3. Telemetria GPS i Rànquing (`skier_sessions`)** | ✅ Complet | **Backend:** Model GeoJSON (`Point`, `LineString`, `trackPoints`) amb índexs `2dsphere`; rutes `/leaderboard` (diari/històric, per estació i mètrica), `/nearby` (`$near`), `/intersects-zone` (`$geoIntersects`), `/stats/:skierId`, `POST /`, `GET /` i `GET /:id`.<br>**Mòbil:** Gravació GPS en directe (i mode simulació), mapa 3D Alpine (MapLibre GL + relleu DEM i perfil altimètric), rànquing, estadístiques personals i cerca `A prop ($near)`. |
| **4. Lloguer de Material (`rental_inventory`)** | ✅ Complet | **Backend:** Catàleg heterogeni amb rang `fit`, reserves incrustades, assignació atòmica sense solapaments i índex únic parcial.<br>**Mòbil:** Catàleg per estació/categoria, formulari de reserva per talla/mida i gestió/anul·lació de reserves. |
| **Transversal: Usuaris i Login (`skiers`)** | ✅ Complet | Col·lecció `skiers` + `/api/skiers` (`login`, `register`, comptes demo `skier_001`–`skier_004`). L'app mostra login a l'obertura, permet **Mode Convidat** per consultes públiques i demana identificar-se per reservar material o gravar baixades. |

---

## 👥 4. Repartiment de Treball per a l'Equip (5 Persones)

- **Integrant 1 (Backend - Estat de Pistes & Change Streams):**
  - Disseny de la col·lecció `slopes_and_lifts` amb dades d'OpenStreetMap.
  - Implementació de l'API REST, WebSocket en temps real amb Change Streams, `/operari`, `/mapa` i simulador de cues.
- **Integrant 2 (Backend - Cercador, Visibilitat & Comparador):**
  - Disseny de la col·lecció `resorts` i servei de visibilitat.
  - Implementació d'índexs de text, cerca parcial, comparador d'estacions i canonades d'agregació.
- **Integrant 3 (Backend & GPS Mòbil - Telemetria, GeoJSON & Rànquing):**
  - Disseny de les col·leccions `skier_sessions` i `skiers` (`skierId` unificat i login).
  - Implementació d'índexs geoespacials `2dsphere`, rànquings diaris/històrics, gravació GPS en directe i mapa 3D.
- **Integrant 4 (Backend - Inventari Heterogeni de Lloguer):**
  - Disseny de la col·lecció `rental_inventory` amb model *schema-free*.
  - Lògica de validació, compatibilitat de talles i registre atòmic de reserves.
- **Integrant 5 (Frontend Mòbil, Desplegament & Coordinació Demo):**
  - Desenvolupament de la interfície d'usuari a React Native / Expo Router (tema clar/fosc "Glacera", Pistes, Estacions, Comparador, Lloguer i navegació).
  - Empaquetament amb Docker (`backend` + `mongo`) i coordinació tècnica de la presentació.

---

## 🛠️ 5. Stack Tecnològic

- **Base de Dades:** MongoDB Atlas (AWS, M0 Free Tier, Replica Set — necessari per a Change Streams) o contenidor local MongoDB 7.0 (`docker-compose.yml`).
- **Backend API:** Node.js, Express 5, TypeScript, Mongoose 9, `ws` (WebSockets), `tsx`, `cors`, `dotenv`.
- **Frontend Mòbil:** React Native, Expo (SDK 58), Expo Router, TypeScript, Expo Go, `expo-location`, `expo-task-manager`, `expo-keep-awake`, `expo-sqlite`, `AsyncStorage`, `react-native-webview` (MapLibre GL 3D), `react-native-web`.
- **Contenització / Desplegament:** Docker i Docker Compose.

---

## 📁 6. Estructura del Repositori

```text
SnowNow/
├── docker/
│   ├── backend.Dockerfile             # Imatge de producció/demo del backend
│   └── backend.Dockerfile.dockerignore
├── docs/
│   └── guio-demo.md                   # Guió de presentació i checklist de la demo
├── snownow-backend/                   # Servidor REST API, WebSocket i lògica de MongoDB
│   ├── public/                        # Interfícies web: mapa.html (/mapa) i operari.html (/operari)
│   ├── src/
│   │   ├── models/                    # Resort, Skier, SkierSession, SlopeAndLift, RentalItem
│   │   ├── realtime/                  # slopesLive.ts (Change Streams + WS) i liveTestPage.ts
│   │   ├── routes/                    # resortRoutes, skierRoutes, skierSessionRoutes, slopeRoutes, rentalRoutes
│   │   ├── scripts/                   # seedSlopes, seedSkierSessions, seedRentalInventory, simulateQueues
│   │   ├── services/                  # resortVisibility.ts (càlcul de visibilitat d'estacions)
│   │   └── index.ts                   # Punt d'entrada Express + servidor WebSocket
│   ├── .env                           # Variables d'entorn locals (ignorat a Git)
│   ├── package.json
│   └── tsconfig.json
│
├── snownow-mobile/                    # Aplicació mòbil React Native (Expo Router)
│   ├── docs/
│   │   └── suposicions-api.md         # Contracte acordat entre l'app mòbil i el backend
│   ├── scripts/
│   │   └── start-expo.cjs             # Arrencada amb detecció automàtica de la IP del Wi-Fi
│   ├── src/
│   │   ├── api/                       # Clients HTTP: client, resorts, slopes, skiers, telemetry, rentals
│   │   ├── app/                       # Pantalles Expo Router (_layout, login, reserva, comparar, estacio/[id], (tabs)/*)
│   │   ├── components/                # AccountButton, GpsRouteTrackerModal, RouteMapModal, ResortCard, RentalItemCard, ThemeToggle
│   │   ├── context/                   # AuthContext (sessió unificada i mode convidat)
│   │   ├── hooks/                     # useSlopesLive (connexió WebSocket en temps real)
│   │   ├── theme/                     # Paletes clar/fosc ("Glacera") i ThemeProvider
│   │   └── utils/                     # gpsTracker (telemetria en segon pla) i dates
│   ├── .env.example                   # Plantilla per a EXPO_PUBLIC_API_URL
│   ├── app.json
│   ├── package.json
│   └── tsconfig.json
│
├── docker-compose.yml                 # Serveis Docker: backend (port 5000) i mongo (port 27017)
├── .gitignore
└── README.md
```

---

## 🗃️ 7. Model de Dades (Col·leccions)

- **`resorts`**: Característiques de l'estació, serveis, superfície esquiable, pistes per color, tipus de neu i visibilitat (índex de text i agregacions).
- **`slopes_and_lifts`**: Pistes i remuntadors reals (OpenStreetMap) amb estat d'obertura, dificultat, temps d'espera i geometria GeoJSON (`2dsphere`), observats amb *Change Streams*.
- **`skiers`**: Perfils d'esquiadors (`skierId` unificat com `skier_001` o registrats nous), credencials xifrades amb `scrypt` i nivell d'esquí.
- **`skier_sessions`**: Telemetria, velocitats, desnivell, `trackPoints` detallats i geometries GeoJSON (`Point` i `LineString` amb índexs `2dsphere`).
- **`rental_inventory`**: Catàleg de material heterogeni (`skis`, `snowboard`, `boots`, `helmet`) amb rang `fit`, atributs flexibles (*Schema-Free*) i reserves incrustades.

---

## ⚙️ 8. Guia d'Instal·lació i Execució

### Requisits Previs
- **Node.js** instal·lat (v18 o superior).
- **Git** instal·lat.
- **Expo Go** instal·lat al telèfon mòbil (iOS o Android).
- *(Opcional)* **Docker Desktop** per executar el backend o MongoDB en contenidors.

---

### Pas 1: Clonar el repositori
```bash
git clone https://github.com/Pujiiiii/Projecte-SnowNow.git
cd SnowNow
```

---

### Pas 2: Configuració i arrencada del Backend (`snownow-backend`)

1. Entra a la carpeta del backend i instal·la dependències:
   ```bash
   cd snownow-backend
   npm install
   ```
2. Crea un fitxer `.env` a l'arrel de `snownow-backend`:
   ```env
   PORT=5000
   MONGO_URI=mongodb+srv://<usuari>:<contrasenya>@<cluster>.mongodb.net/snownow_db?retryWrites=true&w=majority
   ```
   *(Nota: per als Change Streams de pistes en temps real cal un Replica Set com MongoDB Atlas; per a proves bàsiques sense Change Streams també pots aixecar MongoDB local amb `docker compose up -d mongo`).*

3. *(Opcional)* Carrega les dades de prova (pistes/remuntadors, esquiadors, sessions GPS i inventari de lloguer):
   ```bash
   npm run seed:slopes
   npm run seed:skier
   npm run seed:rental
   ```

4. Inicia el servidor:
   - En desenvolupament:
     ```bash
     npm run dev
     ```
   - O amb Docker des de l'arrel del projecte:
     ```bash
     docker compose up --build backend
     ```
   - *(Opcional)* Simulador de cues en directe per a una estació:
     ```bash
     npm run simulate:queues -- "La Molina"
     ```
   - Endpoints web útils del backend:
     - Salut API: `http://localhost:5000/api/health`
     - Panell d'operari: `http://localhost:5000/operari`
     - Mapa 3D en directe: `http://localhost:5000/mapa`

---

### Pas 3: Configuració i arrencada de l'App Mòbil (`snownow-mobile`)

1. Entra al directori de l'app mòbil i instal·la dependències:
   ```bash
   cd snownow-mobile
   npm install
   ```
2. Copia `.env.example` a `.env` i posa-hi la IP local del teu PC (a la mateixa xarxa Wi-Fi que el mòbil):
   ```env
   EXPO_PUBLIC_API_URL=http://<LA_TEVA_IP_WIFI>:5000
   ```
3. Arrenca Expo:
   ```bash
   npm start
   ```
   L'script `scripts/start-expo.cjs` detecta automàticament la IP real del Wi-Fi (evitant adaptadors virtuals de Windows) i sincronitza `.env` si canvies de xarxa. Si la xarxa Wi-Fi bloqueja connexions locals, pots fer `npx expo start --tunnel`.
4. Escaneja el codi QR amb **Expo Go** (Android) o amb la **Càmera** (iOS).
