# The self-hosted Glissando (ADR-0013): the static build served by Caddy, plus the route
# /immich/ to the Immich server named in IMMICH_URL, plus the library service for slideshows on
# the server when a data volume is set (ADR-0018). Build with deploy/build-image.sh, which names
# the commit (the context leaves .git out).

# Matches .node-version.
FROM node:26.13.1-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-fund --no-audit
COPY . .
ARG GLISSANDO_COMMIT
ARG GLISSANDO_COMMIT_DATE
# Unset (not set with --build-arg), these reach npm run build genuinely absent from the
# environment, so a plain build keeps sample music's enabled, published-base default (ADR-0042).
ARG GLISSANDO_SAMPLE_MUSIC
ARG GLISSANDO_SAMPLE_MUSIC_URL
RUN npm run build && npm run build:server

FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS caddy

# The build's Node image: it runs the library service, and carries Caddy's binary.
FROM node:26.13.1-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
# Caddy keeps nothing worth persisting here (no certificates, no saved config).
ENV XDG_CONFIG_HOME=/tmp/caddy-config XDG_DATA_HOME=/tmp/caddy-data
COPY deploy/Caddyfile deploy/immich-proxy.caddy deploy/immich-off.caddy deploy/library-on.caddy deploy/library-off.caddy /etc/caddy/
COPY --chmod=0755 deploy/entrypoint.sh /usr/local/bin/glissando-entrypoint
COPY --from=build /app/dist /srv
COPY --from=build /app/dist-server/glissando-library.mjs /usr/local/lib/glissando/
COPY deploy/supervise.sh /usr/local/lib/glissando/
# A named volume mounted here starts out owned by the user the container runs as.
RUN mkdir /data && chown 10001:10001 /data
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["/usr/local/bin/glissando-entrypoint"]
# Node's image would hand the entrypoint "node" as an argument.
CMD []
