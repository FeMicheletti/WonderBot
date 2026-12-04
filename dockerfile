# ==========================================
# BUILD
# ==========================================
FROM node:22-bookworm-slim AS builder

WORKDIR /app

ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        python3 \
        make \
        g++ \
        git \
        curl \
        ca-certificates \
        libopus-dev \
        libsodium-dev \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./

RUN npm ci

COPY . .

RUN npm run build

# Valida os arquivos compilados
RUN test -f dist/index.js \
    && test -f dist/deploy.js

# Remove dependências de desenvolvimento
RUN npm prune --omit=dev


# ==========================================
# PRODUCTION
# ==========================================
FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PLAYWRIGHT_BROWSERS_PATH=/root/.cache/ms-playwright
ENV PORT=3100

ARG YTDLP_VERSION=2026.11.23
ARG DENO_VERSION=2.9.8

# Dependências de runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        python3 \
        ffmpeg \
        curl \
        unzip \
        ca-certificates \
        libopus0 \
        libsodium23 \
    && rm -rf /var/lib/apt/lists/*

# Instala yt-dlp
RUN curl -fsSL \
    "https://github.com/yt-dlp/yt-dlp/releases/download/${YTDLP_VERSION}/yt-dlp" \
    -o /usr/local/bin/yt-dlp \
    && chmod +x /usr/local/bin/yt-dlp

# Instala Deno
RUN curl -fsSL \
    "https://github.com/denoland/deno/releases/download/v${DENO_VERSION}/deno-x86_64-unknown-linux-gnu.zip" \
    -o /tmp/deno.zip \
    && unzip /tmp/deno.zip -d /usr/local/bin \
    && chmod +x /usr/local/bin/deno \
    && rm -f /tmp/deno.zip

# Copia a aplicação e dependências
COPY --from=builder /app/package.json ./
COPY --from=builder /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist

# Preserva estrutura original e arquivos utilizados pelo bot
COPY --from=builder /app/src ./src

# Instala somente Chromium e suas dependências
RUN ./node_modules/.bin/playwright install --with-deps chromium \
    && rm -rf /var/lib/apt/lists/* \
    && npm cache clean --force

# Preserva os caminhos dos mounts
RUN mkdir -p \
    /app/youtube-profile \
    /app/src/storage/data

# Valida dependências de runtime
RUN node -v \
    && python3 --version \
    && yt-dlp --version \
    && deno --version \
    && ffmpeg -version \
    && node -e "require('@discordjs/opus')"

COPY docker-entrypoint.wonder.sh ./

RUN chmod +x docker-entrypoint.wonder.sh

EXPOSE 3100

ENTRYPOINT ["./docker-entrypoint.wonder.sh"]