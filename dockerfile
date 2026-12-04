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

RUN if [ -f package-lock.json ]; then \
        npm ci --include=dev; \
    else \
        npm install --include=dev; \
    fi

COPY . .

RUN npm install --include=dev --save-prod sodium-native

RUN npm run build

# Valida a compilação e as dependências
RUN test -f dist/index.js \
    && test -f dist/deploy.js \
    && test -f tsconfig.json \
    && test -x node_modules/.bin/ts-node-dev

RUN node -e "require('sodium-native')" \
    && node -e "require('@discordjs/opus')"


# ==========================================
# RUNTIME
# ==========================================
FROM node:22-bookworm-slim AS runner

WORKDIR /app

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

# YT-DLP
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
COPY --from=builder /app/tsconfig*.json ./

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
    && node -e "require('sodium-native')" \
    && test -x node_modules/.bin/ts-node-dev \
    && test -f tsconfig.json \
    && test -f src/index.ts \
    && test -f dist/deploy.js

COPY docker-entrypoint.wonder.sh ./

RUN chmod +x docker-entrypoint.wonder.sh

EXPOSE 3100

ENTRYPOINT ["./docker-entrypoint.wonder.sh"]