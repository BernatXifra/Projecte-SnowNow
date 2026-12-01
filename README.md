# ❄️ SnowNow

> **Plataforma mòbil integral per a estacions d'esquí**  
> Projecte acadèmic per a l'assignatura de **Sistemes de Gestió de Bases de Dades (SGBD)**.

---

## 📌 1. Resum Executiu del Projecte

- **Nom del producte:** SnowNow (anteriorment SnowPulse 360).
- **Objectiu:** Crear una plataforma mòbil per a estacions d'esquí que unifiqui la gestió operativa en temps real amb l'experiència digital de l'esquiador.
- **Enfocament de l'equip:** El projecte integra 4 mòduls funcionals interconnectats (més un sistema transversal d'autenticació i `skierId` unificat) sobre una mateixa infraestructura no relacional per distribuir el treball equitativament entre els 5 integrants del grup.

---

## 🗄️ 2. SGBD Escollit i Justificació Tècnica

- **SGBD Escollit:** MongoDB (Sistema de Gestió de Bases de Dades Orientat a Documents / JSON) allotjat a **MongoDB Atlas (AWS - M0 Free Tier)** o en local mitjançant **Docker (`mongo:7.0`)**.
- **Justificació respecte al model relacional:**
  - **Flexibilitat d'Esquema (*Schema-Free*):** Permet emmagatzemar l'inventari de lloguer heterogeni (esquís, taules, botes, cascs) amb atributs propis i dinàmics sense taules intermèdies buides ni columnes nul·les.
  - **Consultes Geoespacials (`2dsphere`):** Permet indexar i consultar coordenades GPS (`Point`) i trajectòries (`LineString`) en format GeoJSON amb operadors `$near` i `$geoIntersects`.
  - **Processament de Rànquings i Analítica (*Aggregation Framework*):** Permet calcular taules de classificació (*leaderboards*) diàries i històriques, estadístiques d'esquiador i cerques paginades mitjançant canonades d'agregació (`$match`, `$group`, `$sort`, `$facet`).
  - **Actualitzacions en Temps Real (*Change Streams*):** Permet escoltar canvis d'estat a pistes i cues de remuntadors directament des del conjunt de rèpliques i notificar l'aplicació sense necessitat de sondeig continu (*polling*).

---

## 🚀 3. Estat Actual dels Mòduls (MVP)

| Mòdul | Estat | Resum del que hi ha implementat |
| :--- | :--- | :--- |
| **1. Estat de Pistes i Remuntadors** | ⏳ Pendent | Pantalla *placeholder* a l'app mòbil. Pendent d'implementar el model `slopes_and_lifts`, API REST i WebSockets / Change Streams al backend. |
| **2. Cercador d'Estacions (`resorts`)** | 🟡 Parcial | **Backend:** `GET /api/resorts/search` amb índex `$text`, filtres (`country`, `region`, `service`, `minSkiAreaKm`/`maxSkiAreaKm`) i paginació (`$facet`).<br>**Mòbil:** Pantalla de cerca amb *debounce* i filtres.<br>**Pendent:** camps `slopes`, `snowType`, `visibility`, filtre `difficulty`, `GET /api/resorts/:id` i cerca parcial per nom (veure [suposicions-api.md](snownow-mobile/docs/suposicions-api.md)). |
| **3. Telemetria GPS i Rànquing (`skier_sessions`)** | ✅ Complet | **Backend:** Model GeoJSON (`Point`, `LineString`, `trackPoints`) amb índexs `2dsphere`; rutes `/leaderboard` (diari/històric, per estació i mètrica), `/nearby` (`$near`), `/intersects-zone` (`$geoIntersects`), `/stats/:skierId`, `POST /`, `GET /` i `GET /:id`.<br>**Mòbil:** Gravació GPS en directe (i mode simulació), mapa 3D Alpine (MapLibre GL + relleu DEM i perfil altimètric), rànquing, estadístiques personals i cerca `A prop ($near)`. |
| **4. Lloguer de Material (`rental_inventory`)** | ✅ Complet | **Backend:** Catàleg heterogeni amb rang `fit`, reserves incrustades, assignació atòmica sense solapaments i índex únic parcial.<br>**Mòbil:** Catàleg per estació/categoria, formulari de reserva per talla/mida i gestió/anul·lació de reserves. |
| **Transversal: Usuaris i Login (`skiers`)** | ✅ Complet | Col·lecció `skiers` + `/api/skiers` (`login`, `register`, comptes demo `skier_001`–`skier_004`). L'app mostra login a l'obertura, permet **Mode Convidat** per consultes públiques i demana identificar-se per reservar material o gravar baixades. |

---

## 👥 4. Repartiment de Treball per a l'Equip (5 Persones)

- **Integrant 1 (Backend - Estat de Pistes & Change Streams):**
  - Disseny de la col·lecció `slopes_and_lifts`.
  - Implementació de l'API i la reactivitat en temps real mitjançant Change Streams de MongoDB.
- **Integrant 2 (Backend - Cercador & Aggregations):**
  - Disseny de la col·lecció `resorts`.
  - Implementació d'índexs de text i canonades d'agregació per a cerques i mètriques.
- **Integrant 3 (Backend & GPS Mòbil - Telemetria, GeoJSON & Rànquing):**
  - Disseny de les col·leccions `skier_sessions` i `skiers` (`skierId` unificat i login).
  - Implementació d'índexs geoespacials `2dsphere`, rànquings diaris/històrics, gravació GPS en directe i mapa 3D.
- **Integrant 4 (Backend - Inventari Heterogeni de Lloguer):**
  - Disseny de la col·lecció `rental_inventory` amb model *schema-free*.
  - Lògica de validació, compatibilitat de talles i registre de reserves.
- **Integrant 5 (Frontend Mòbil, Desplegament & Coordinació Demo):**
  - Desenvolupament de la interfície d'usuari a React Native / Expo Router (tema clar/fosc "Glacera", Estacions, Lloguer i navegació).
  - Empaquetament amb Docker i coordinació tècnica de la presentació.

---

## 🛠️ 5. Stack Tecnològic

- **Base de Dades:** MongoDB Atlas (AWS, M0 Free Tier, Replica Set) o contenidor local MongoDB 7.0 (`docker-compose.yml`).
- **Backend API:** Node.js, Express 5, TypeScript, Mongoose 9, `tsx`, `cors`, `dotenv`.
- **Frontend Mòbil:** React Native, Expo (SDK 58), Expo Router, TypeScript, Expo Go, `expo-location`, `expo-task-manager`, `expo-keep-awake`, `expo-sqlite`, `AsyncStorage`, `react-native-webview` (MapLibre GL 3D).
- **Contenització / Desplegament:** Docker Compose.

---

## 📁 6. Estructura del Repositori

```text
SnowNow/
├── snownow-backend/               # Servidor REST API i lògica de MongoDB
│   ├── src/
│   │   ├── models/                # Esquemes Mongoose: Resort, Skier, SkierSession, RentalItem
│   │   ├── routes/                # Rutes Express: resortRoutes, skierRoutes, skierSessionRoutes, rentalRoutes
│   │   ├── scripts/               # Seeds: seedSkierSessions.ts, seedRentalInventory.ts
│   │   └── index.ts               # Punt d'entrada del servidor Express
│   ├── .env                       # Variables d'entorn locals (ignorat a Git)
│   ├── package.json
│   └── tsconfig.json
│
├── snownow-mobile/                # Aplicació mòbil React Native (Expo Router)
│   ├── docs/
│   │   └── suposicions-api.md     # Contracte acordat entre l'app mòbil i el backend
│   ├── scripts/
│   │   └── start-expo.cjs         # Arrencada amb detecció automàtica de la IP del Wi-Fi
│   ├── src/
│   │   ├── api/                   # Clients HTTP: client, resorts, skiers, telemetry, rentals
│   │   ├── app/                   # Pantalles Expo Router (_layout, login, reserva, (tabs)/*)
│   │   ├── components/            # AccountButton, GpsRouteTrackerModal, RouteMapModal, ResortCard, etc.
│   │   ├── context/               # AuthContext (sessió unificada i mode convidat)
│   │   ├── theme/                 # Paletes clar/fosc ("Glacera") i ThemeProvider
│   │   └── utils/                 # gpsTracker (telemetria en segon pla) i dates
│   ├── .env.example               # Plantilla per a EXPO_PUBLIC_API_URL
│   ├── app.json
│   ├── package.json
│   └── tsconfig.json
│
├── docker-compose.yml             # Servei MongoDB 7.0 local (opcional si no s'usa Atlas)
├── .gitignore
└── README.md
```

---

## 🗃️ 7. Model de Dades (Col·leccions)

- **`resorts`**: Característiques de l'estació, serveis i superfície esquiable (índex de text i agregacions).
- **`skiers`**: Perfils d'esquiadors (`skierId` unificat com `skier_001` o registrats nous), credencials xifrades amb `scrypt` i nivell d'esquí.
- **`skier_sessions`**: Telemetria, velocitats, desnivell, `trackPoints` detallats i geometries GeoJSON (`Point` i `LineString` amb índexs `2dsphere`).
- **`rental_inventory`**: Catàleg de material heterogeni (`skis`, `snowboard`, `boots`, `helmet`) amb rang `fit`, atributs flexibles (*Schema-Free*) i reserves incrustades.
- **`slopes_and_lifts`** *(pendent)*: Estat d'obertura, dificultat i cues en pistes i remuntadors (amb *Change Streams*).

---

## ⚙️ 8. Guia d'Instal·lació i Execució

### Requisits Previs
- **Node.js** instal·lat (v18 o superior).
- **Git** instal·lat.
- **Expo Go** instal·lat al telèfon mòbil (iOS o Android).
- *(Opcional)* **Docker Desktop** si es vol executar MongoDB en local.

---

### Pas 1: Clonar el repositori
```bash
git clone https://github.com/Pujiiiii/Projecte-SnowNow.git
cd SnowNow
```

---

### Pas 2: Base de dades i arrencada del Backend (`snownow-backend`)

1. *(Opcional)* Si fas servir MongoDB en local amb Docker en lloc d'Atlas:
   ```bash
   docker compose up -d
   ```
2. Entra a la carpeta del backend i instal·la dependències:
   ```bash
   cd snownow-backend
   npm install
   ```
3. Crea un fitxer `.env` a l'arrel de `snownow-backend`:
   ```env
   PORT=5000
   MONGO_URI=mongodb+srv://<usuari>:<contrasenya>@<cluster>.mongodb.net/snownow_db?retryWrites=true&w=majority
   ```
   *(O `mongodb://localhost:27017/snownow_db` si fas servir el contenidor Docker local).*

4. *(Opcional)* Carrega les dades de prova (esquiadors demo, sessions GPS i inventari de lloguer):
   ```bash
   npm run seed:skier
   npm run seed:rental
   ```

5. Inicia el servidor amb recàrrega automàtica:
   ```bash
   npm run dev
   ```
   Pots comprovar que respon correctament obrint `http://localhost:5000/api/health`.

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
