#!/usr/bin/env bash
# 发布 mp 到 mp.wenfu.dev：构建 dist、同步、装 nginx、没有证书就申请。
#
#   bash scripts/deploy.sh
#   pnpm deploy
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

# shellcheck source=scripts/lib/remote.sh
source "$ROOT/scripts/lib/remote.sh"

load_production_env

DIST="$ROOT/dist"
DOMAIN="$MP_DOMAIN"
WEB_ROOT="$MP_WEB_ROOT"
SITE_AVAILABLE="/etc/nginx/sites-available/${DOMAIN}"
SITE_ENABLED="/etc/nginx/sites-enabled/${DOMAIN}"
MARKER='Markdown 预览与导出'

log() { printf '[mp] %s\n' "$*"; }
die() { printf '[mp] %s\n' "$*" >&2; exit 1; }

install_nginx() {
  local conf="$1"
  log "安装 nginx 站点 ${DOMAIN}"
  remote_scp "$conf" "/tmp/${DOMAIN}.conf"
  remote_ssh "cp /tmp/${DOMAIN}.conf ${SITE_AVAILABLE} && ln -sfn ${SITE_AVAILABLE} ${SITE_ENABLED} && nginx -t && systemctl reload nginx"
}

[ -f "$DIST/index.html" ] || die "缺少 $DIST/index.html（请先 pnpm build）"

log "同步到 ${REMOTE_TARGET}:${WEB_ROOT}"
remote_ssh "mkdir -p $(printf '%q' "$WEB_ROOT") /var/www/certbot"
remote_rsync "${DIST}/" "${WEB_ROOT}/"
remote_ssh "chmod -R a+rX $(printf '%q' "$WEB_ROOT")"

if ! remote_ssh "test -f /etc/letsencrypt/live/${DOMAIN}/fullchain.pem"; then
  install_nginx "$ROOT/deploy/nginx/${DOMAIN}.http-only.conf"
  log "申请证书 ${DOMAIN}"
  remote_ssh "certbot certonly --webroot -w /var/www/certbot -d ${DOMAIN} --non-interactive --agree-tos --keep-until-expiring"
fi

install_nginx "$ROOT/deploy/nginx/${DOMAIN}.conf"

log "检查已同步文件与 https://${DOMAIN}/"
remote_ssh "grep -aq '${MARKER}' $(printf '%q' "$WEB_ROOT/index.html")" || die "远端首页没有「${MARKER}」"
UA='Mozilla/5.0 (compatible; mp-deploy/1.0)'
ok=0
for _ in 1 2 3 4 5; do
  code="$(curl -sS -o /tmp/mp-deploy-check.html -w '%{http_code}' -A "$UA" "https://${DOMAIN}/" || true)"
  if [ "$code" = "200" ] && grep -aq "$MARKER" /tmp/mp-deploy-check.html; then
    ok=1
    break
  fi
  sleep 1
done
[ "$ok" = 1 ] || die "HTTPS 首页检查失败（可能被 CDN 暂时拦截）"

# Probe first hashed asset referenced by the built index (script or stylesheet).
asset="$(
  grep -Eo '(src|href)="(/assets/[^"]+\.(js|css))"' /tmp/mp-deploy-check.html \
    | head -1 \
    | sed -E 's/.*(src|href)="([^"]+)".*/\2/' || true
)"
if [ -n "${asset:-}" ]; then
  asset_type="$(curl -fsSI -A "$UA" "https://${DOMAIN}${asset}" | tr -d '\r' | grep -i '^content-type:' | head -1 || true)"
  printf '%s\n' "$asset_type" | grep -Eqi 'javascript|ecmascript|css' \
    || die "构建资源 Content-Type 异常（${asset}）：$asset_type"
fi

log "已发布 https://${DOMAIN}/"
