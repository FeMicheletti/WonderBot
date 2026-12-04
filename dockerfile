# ==========================================
# BUILD
# ==========================================
FROM node:22-bookworm-slim AS builder

WORKDIR /app

ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        python3 \
        python-is-python3 \
        make \
        g++ \
        git \
        curl \
        ca-certificates \
        libopus-dev \
        libsodium-dev \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./

# Instala as dependências
RUN if [ -f package-lock.json ]; then \
        npm ci; \
    else \
        npm install; \
    fi

COPY . .

RUN npm install --save-prod sodium-native

RUN npm run build

# Valida a compilação
RUN test -f dist/index.js \
    && test -f dist/deploy.js

# Remove dependências de desenvolvimento
RUN npm prune --omit=dev

RUN node -e "require('sodium-native')" \
    && node -e "require('@discordjs/opus')"

# ==========================================
# PRODUCTION
# ==========================================
FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3100
ENV PLAYWRIGHT_BROWSERS_PATH=/root/.cache/ms-playwright

ARG YTDLP_VERSION=2026.11.23
ARG DENO_VERSION=2.9.8

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        python3 \
        python3-pip \
        python-is-python3 \
        ffmpeg \
        curl \
        unzip \
        ca-certificates \
        libopus0 \
        libsodium23 \
    && rm -rf /var/lib/apt/lists/*

# YT-DLP com dependências adicionais
RUN python3 -m pip install \
    --no-cache-dir \
    --break-system-packages \
    "yt-dlp[default]==${YTDLP_VERSION}"

# Deno
RUN curl -fsSL \
    "https://github.com/denoland/deno/releases/download/v${DENO_VERSION}/deno-x86_64-unknown-linux-gnu.zip" \
    -o /tmp/deno.zip \
    && unzip /tmp/deno.zip -d /usr/local/bin \
    && chmod +x /usr/local/bin/deno \
    && rm -f /tmp/deno.zip

# Aplicação
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src ./src

# Chromium
RUN ./node_modules/.bin/playwright install --with-deps chromium \
    && rm -rf /var/lib/apt/lists/* \
    && npm cache clean --force

# Diretórios persistentes
RUN mkdir -p \
    /app/youtube-profile \
    /app/src/storage/data

# Validações
RUN node -v \
    && python3 --version \
    && yt-dlp --version \
    && deno --version \
    && ffmpeg -version \
    && node -e "require('@discordjs/opus')" \
    && node -e "require('sodium-native')"

COPY docker-entrypoint.wonder.sh ./

RUN chmod +x docker-entrypoint.wonder.sh

EXPOSE 3100

ENTRYPOINT ["./docker-entrypoint.wonder.sh"]