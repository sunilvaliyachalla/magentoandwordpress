# Magentov2 backend (Magento 2 on Docker)

| Service | Image | Purpose | Host port |
| --- | --- | --- | --- |
| varnish | varnish:7.7 | Full-page and GraphQL GET cache, front door | 8080 |
| nginx | nginx:1.28-alpine | Serves Magento, CORS + rate limit for `/graphql` and `/rest` | 8081 |
| php | built from `docker/php` | PHP 8.3-FPM with Magento's extensions and Composer | — |
| cron | same image | Runs `bin/magento cron:run` every minute (indexers, queues, emails) | — |
| db | mysql:8.4 | Database | 127.0.0.1:3306 |
| opensearch | opensearchproject/opensearch:3 | Catalog search | — |
| valkey | valkey/valkey:8.1-alpine | Cache (db 0), page cache (db 1), sessions (db 2) | — |
| rabbitmq | rabbitmq:4.3-management-alpine | Async and bulk REST operations | 127.0.0.1:15672 (UI) |

Versions follow Adobe's supported list for Magento Open Source 2.4.8. To move to 2.4.9, set `MAGENTO_VERSION=2.4.9` and `PHP_VERSION=8.5` in `.env` and check Adobe's system requirements for the matching service versions.

## Install

```bash
cp .env.example .env
cp auth.json.example auth.json   # add your repo.magento.com keys, or use MAGENTO_DISTRIBUTION=mageos
bin/setup
```

## Useful commands

```bash
bin/magento cache:flush
bin/magento indexer:reindex
bin/magento queue:consumers:list
bin/composer require vendor/module
bin/cli                          # shell in the PHP container
docker compose logs -f php nginx
docker compose down              # stop (data stays in Docker volumes)
docker compose down -v           # stop and delete all data
```

## Notes

- nginx only starts cleanly after Magento is installed, because it includes Magento's own `nginx.conf.sample` from `src/`. Run `bin/setup` first.
- `bin/setup` overwrites `docker/varnish/default.vcl` with the VCL Magento generates. That change is expected; commit it if you want to keep the generated VCL.
- PHP runs as your host user (`HOST_UID`/`HOST_GID`) so you can edit files in `src/` directly.
- Custom modules live in `modules/` and are copied into `src/app/code/` by `bin/setup`.
