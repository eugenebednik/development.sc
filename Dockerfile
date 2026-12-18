FROM caddy:2.11.9-alpine

COPY Caddyfile /etc/caddy/Caddyfile
COPY site/ /srv/

# The pages name the shared files as /assets/v-dev/... Put a short fingerprint of those files in
# place of "dev", so that every release has new addresses for them and a browser never shows
# an old picture or style with a new page.
RUN set -eu; \
    version="$(find /srv/shared -type f | sort | xargs cat | sha256sum | cut -c1-10)"; \
    sed -i "s|/assets/v-dev/|/assets/v-${version}/|g" /srv/home/*.html /srv/mcp/*.html /srv/shared/*.html; \
    ! grep -r -l "/assets/v-dev/" /srv; \
    caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile; \
    chown -R nobody:nobody /srv

ENV XDG_CONFIG_HOME=/tmp/caddy-config XDG_DATA_HOME=/tmp/caddy-data
USER nobody
EXPOSE 8080
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
