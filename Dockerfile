# Obraz Piecomat: aplikacja Next.js (standalone) + narzędzia do migracji bazy.
FROM node:22-bookworm-slim AS baza
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM baza AS zaleznosci
COPY package.json package-lock.json ./
RUN npm ci

# Budowa aplikacji
FROM zaleznosci AS budowa
COPY . .
# prisma.config.ts wymaga DATABASE_URL; przy budowie baza nie jest potrzebna, więc wystarczy atrapa.
# Prawdziwy adres podaje docker-compose przy uruchomieniu.
RUN DATABASE_URL=postgres://budowa:budowa@127.0.0.1:1/budowa npx prisma generate \
 && DATABASE_URL=postgres://budowa:budowa@127.0.0.1:1/budowa npm run build

# Narzędzia: migracje bazy, seed, tworzenie kont (docker compose run --rm migracje …)
FROM budowa AS narzedzia
ENV NODE_ENV=production
CMD ["npx", "prisma", "migrate", "deploy"]

# Obraz produkcyjny – tylko to, co potrzebne do działania
FROM baza AS aplikacja
# TZ: daty bez jawnej strefy (logi, domyślne formatowanie) w czasie polskim; kod i tak podaje Europe/Warsaw jawnie.
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 TZ=Europe/Warsaw
RUN useradd --system --uid 1001 piecomat && mkdir -p /dane/pliki && chown piecomat /dane/pliki
COPY --from=budowa --chown=piecomat /app/.next/standalone ./
COPY --from=budowa --chown=piecomat /app/.next/static ./.next/static
COPY --from=budowa --chown=piecomat /app/public ./public
COPY --from=budowa --chown=piecomat /app/assets ./assets
COPY --from=budowa --chown=piecomat /app/content ./content
# Wersja (skrót commita) do /api/zdrowie i /panel/system – podaje deploy/wdroz.sh. Na końcu, żeby nie psuć cache warstw.
ARG WERSJA_COMMIT=nieznana
ENV WERSJA_COMMIT=$WERSJA_COMMIT
USER piecomat
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/zdrowie').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
