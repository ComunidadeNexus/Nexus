# Marketplace — melhorias (notificações, reputação, expiração, prévia)

A migração `supabase/migrations/20270101010000_marketplace_improvements.sql` **não deve ser aplicada neste PR em produção**. Só os arquivos entram no repositório.

## Ordem para aplicar (quando o dono decidir)

1. `20261231190000_marketplace_classifieds_security.sql` (já no ar, se ainda não rodou)
2. `20261231233000_marketplace_function_grants.sql`
3. `20270101010000_marketplace_improvements.sql`

A prévia de link no WhatsApp/Instagram só lê anúncio ativo com a chave anônima quando `marketplace_public_enabled = true`. Com o marketplace fechado, o crawler recebe a prévia genérica da Nexus.

## pg_cron

Se a extensão `pg_cron` estiver disponível, a migração agenda `expire_marketplace_listings()` todo dia às 06:15 UTC. No Postgres local desta checagem a extensão não existia; nesse caso rode:

```sql
SELECT public.expire_marketplace_listings();
```

uma vez por dia (cron do painel ou `pg_cron` depois de ativar a extensão).

## E-mail

O projeto não tem infraestrutura de envio de e-mail. As notificações ficam só no sino.

## Rollback

Rode `scripts/rollback_marketplace_improvements.sql`. Anúncios `expired` voltam para `paused`. As avaliações são apagadas com a tabela.
