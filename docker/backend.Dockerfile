# Imatge del backend de SnowNow (snownow-backend) per a les proves de laboratori i la demo.
# Es construeix des de docker-compose amb context ./snownow-backend, així no cal tocar
# aquella carpeta. La connexió a MongoDB Atlas arriba amb el .env en temps d'execució
# (env_file), mai es copia dins la imatge.

FROM node:24-alpine

WORKDIR /app

# Primer només les dependències, perquè Docker les reaprofiti si el codi canvia
COPY package*.json ./
RUN npm install --no-audit --no-fund

COPY tsconfig.json ./
COPY src ./src
# Pàgines del mòdul 1 que serveix Express: /mapa (mapa 3D) i /operari
COPY public ./public

ENV PORT=5000
EXPOSE 5000

# El projecte s'executa amb tsx (igual que npm run dev, però sense recàrrega automàtica)
CMD ["npx", "tsx", "src/index.ts"]
