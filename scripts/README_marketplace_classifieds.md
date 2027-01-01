# Marketplace classificados — migração e abertura

A migração `supabase/migrations/20261231190000_marketplace_classifieds_security.sql` **não deve ser aplicada neste PR em produção**. O projeto remoto está hibernado; só os arquivos entram no repositório.

## O que a migração faz

- Recria as políticas RLS de `marketplace_listings`, `marketplace_favorites` e `marketplace_messages`.
- Conta visualização pela função `increment_marketplace_listing_view` (uma vez por usuário e anúncio).
- Restringe upload no bucket `marketplace` à pasta do próprio usuário e a quem pode anunciar.
- Cria `marketplace_public_enabled` (padrão `false`) e `marketplace_require_approval` (padrão `false`, anúncio novo entra `active`).
- Acrescenta `reported_listing_id` em `reports`.
- Impede o dono de reativar anúncio `removed` pela moderação e de ativar anúncio ainda sem `approved_at`.
- Conta view só pela função `increment_marketplace_listing_view`, com guarda privada na mesma transação.

## Aplicar (quando o dono decidir)

1. No painel do Supabase, ou com a CLI ligada ao projeto, rode o SQL da migração.
2. Confira as chaves em `system_settings`.
3. Publique o frontend deste PR.

## Abrir para a comunidade (sem novo deploy)

No `/admin/marketplace`, ligue **Marketplace aberto para a comunidade**. Isso grava `marketplace_public_enabled = true`. As políticas e a tela deixam de ficar só para admin.

Para exigir aprovação, ligue **Anúncio novo entra em análise**.

## Rollback

Rode `scripts/rollback_marketplace_classifieds_security.sql`. Os anúncios e mensagens permanecem.
