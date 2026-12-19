FROM caddy:2.11.9-alpine

COPY Caddyfile /etc/caddy/Caddyfile
COPY site/ /srv/

# The pages name the shared files as /assets/v-dev/... Put a short fingerprint in place of "dev":
# of those files and of the server's settings. A change of either gives the files new addresses,
# so no browser and no cache in front of the site (Cloudflare keeps a file together with its
# headers) goes on serving an old picture, style or header.
RUN set -eu; \
    version="$({ find /srv/shared -type f | sort | xargs cat; cat /etc/caddy/Caddyfile; } | sha256sum | cut -c1-10)"; \
    find /srv/home /srv/shared -name '*.html' -exec sed -i "s|/assets/v-dev/|/assets/v-${version}/|g" {} +; \
    ! grep -r -l "/assets/v-dev/" /srv; \
    caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile; \
    chown -R nobody:nobody /srv

ENV XDG_CONFIG_HOME=/tmp/caddy-config XDG_DATA_HOME=/tmp/caddy-data
USER nobody
EXPOSE 8080
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
