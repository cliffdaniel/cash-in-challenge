# Cash-In Challenge

## Overview

Backend NestJS para un flujo financiero de Wallet Cash-In.

El proyecto implementa:

- creacion de operaciones de cash-in mediante `POST /cash-in`;
- idempotencia durable con `Idempotency-Key`;
- proteccion ante requests concurrentes;
- integracion simulada con payment provider;
- separacion entre pago rechazado y resultado incierto;
- estado `PENDING_PROVIDER` para resultados no concluyentes;
- webhooks del provider con deduplicacion persistente;
- settlement transaccional con ledger y actualizacion segura del wallet.

## Stack

- Node.js 22
- NestJS 11.2.1
- TypeScript 5.9.3 con `strict: true`
- PostgreSQL 16
- Prisma 7.9.1
- Docker / Docker Compose
- pnpm 10.33.0

## Como Ejecutar

### Todo con Docker

Desde cero:

```bash
pnpm install
docker compose up --build
```

Compose levanta:

- `postgres`, usando PostgreSQL 16 y healthcheck con `pg_isready`;
- `app`, expuesta en `http://localhost:3000`.

Dentro del container, la API usa:

```text
postgresql://cash_in:cash_in_local_password@postgres:5432/cash_in
```

Antes de iniciar NestJS, el container ejecuta:

```bash
pnpm prisma migrate deploy
```

El build de la imagen tambien ejecuta `pnpm prisma generate` y `pnpm build`.

### App local sin Docker

La aplicacion tambien puede ejecutarse localmente si existe un PostgreSQL accesible por `DATABASE_URL`.

Una configuracion local de desarrollo esta en `.env.example`:

```text
DATABASE_URL=postgresql://cash_in:cash_in_local_password@localhost:5432/cash_in
```

Comandos:

```bash
pnpm install
export DATABASE_URL="postgresql://cash_in:cash_in_local_password@localhost:5432/cash_in"
pnpm prisma generate
pnpm prisma migrate deploy
pnpm start:dev
```

Para esta opcion, la base de datos debe estar levantada antes de iniciar NestJS. Puede usarse el PostgreSQL de Compose o una instancia local equivalente. La API lee `DATABASE_URL` desde el entorno del proceso.

## API

### POST /cash-in

Header requerido:

```http
Idempotency-Key: 550e8400-e29b-41d4-a716-446655440000
```

Body:

```json
{
  "user_id": "usr_abc123",
  "amount": 100.0,
  "currency": "PEN",
  "payment_method": "card_xyz"
}
```

Respuesta exitosa:

```json
{
  "operation_id": "7e1fed74-3035-4bac-86a7-3fb4b9a2be54",
  "status": "completed",
  "amount": 100.0,
  "new_balance": 350.0
}
```

Comportamiento idempotente:

- primera request con una key nueva crea la operacion;
- retry con la misma key y el mismo payload devuelve la operacion persistida;
- misma key con un payload diferente responde `409 Conflict`;
- requests concurrentes con la misma key compiten contra PostgreSQL y terminan en una sola operacion.

La validacion rechaza headers ausentes o invalidos, amounts no positivos, amounts con mas de dos decimales, currencies invalidas y campos inesperados.

### POST /webhooks/payment

Body:

```json
{
  "event_id": "evt_123",
  "operation_id": "7e1fed74-3035-4bac-86a7-3fb4b9a2be54",
  "type": "payment.completed",
  "provider_reference": "payment_456"
}
```

Eventos soportados:

- `payment.completed`
- `payment.failed`

Respuesta para webhooks validos, incluyendo duplicados:

```json
{
  "received": true
}
```

Un webhook duplicado no es error HTTP. Se registra o detecta mediante `provider_event_id` y no vuelve a aplicar efectos financieros.

## Estados Del Cash-In

Estados persistidos:

```text
CREATED
PROCESSING
PENDING_PROVIDER
COMPLETED
FAILED
```

`PENDING_PROVIDER` significa que el provider no confirmo si el cobro termino exitosamente o fue rechazado. No se asume failure y no se vuelve a cobrar a ciegas.

Transiciones validas:

```text
CREATED
  -> PROCESSING

PROCESSING
  -> COMPLETED
  -> FAILED
  -> PENDING_PROVIDER

PENDING_PROVIDER
  -> COMPLETED
  -> FAILED

COMPLETED
  terminal

FAILED
  terminal
```

## Idempotencia Y Concurrencia

La idempotencia vive en PostgreSQL, no en memoria local.

`cash_in_operations.idempotency_key` tiene una constraint `UNIQUE`. El repository intenta insertar primero; si PostgreSQL rechaza por unique violation, busca y devuelve la operacion existente.

Para procesar una operacion se usa un claim atomico:

```text
UPDATE ... WHERE id = operationId AND status = CREATED
```

Solo la instancia que logra cambiar `CREATED -> PROCESSING` llama a `PaymentProvider.charge()`. Si varios pods intentan procesar la misma operacion al mismo tiempo, PostgreSQL garantiza que solo uno obtiene el claim.

El fingerprint del request se guarda como `request_hash`. Si la misma `Idempotency-Key` llega con un payload distinto, la capa de aplicacion devuelve conflicto.

## Seguridad Financiera

El flujo distingue explicitamente:

- `succeeded`: el provider confirmo el cobro;
- `rejected`: el provider confirmo que no cobro;
- `unknown`: no sabemos si cobro o no.

Un timeout o error de red no se convierte en `FAILED`. El resultado `unknown` deja la operacion en `PENDING_PROVIDER`.

No hay retry ciego de `charge()`. La reconciliacion consulta `PaymentProvider.getPaymentStatus(operationId)` y nunca vuelve a ejecutar `charge()`.

## Wallet Y Ledger

El settlement exitoso ocurre dentro de una transaccion PostgreSQL:

```text
1. crear o actualizar wallet
2. crear ledger entry
3. marcar la operacion como COMPLETED
```

La tabla `ledger_entries` tiene `UNIQUE(operation_id)`, por lo que una operacion de cash-in no puede generar dos creditos equivalentes.

El balance se incrementa con una operacion atomica de Prisma/PostgreSQL, no con `read balance -> sumar en Node -> write balance`.

Si falla una parte del settlement, la transaccion hace rollback. Esto evita estados parciales como ledger creado sin balance actualizado, u operacion `COMPLETED` sin credito financiero.

Retries, webhooks duplicados y carreras entre webhook y respuesta original reutilizan el mismo settlement. Por eso no acreditan dos veces.

## Webhooks

Los webhooks se persisten en `webhook_events`.

La deduplicacion usa `provider_event_id` con constraint `UNIQUE`. El repository intenta insertar directamente y trata la unique violation como `duplicate`.

Eventos fuera de orden no degradan estados terminales:

- `COMPLETED` no pasa a `FAILED`;
- `FAILED` no pasa a `COMPLETED`.

Si un webhook `payment.completed` y la respuesta original del provider intentan completar la operacion al mismo tiempo, ambos pasan por el settlement transaccional. El ledger y el balance se actualizan una sola vez.

## Reconciliation

Las operaciones en `PENDING_PROVIDER` pueden reconciliarse mediante `ReconcileCashInOperationService`.

El servicio:

- consulta `PaymentProvider.getPaymentStatus(operationId)`;
- si el provider responde `succeeded`, ejecuta el settlement financiero;
- si responde `rejected`, marca la operacion como `FAILED`;
- si responde `unknown`, mantiene `PENDING_PROVIDER`.

En este challenge existe el caso de uso testeable, pero no se agrego scheduler, queue, cron ni worker. Eso queda fuera del alcance actual.

## Base De Datos

Tablas reales:

```text
cash_in_operations
wallets
ledger_entries
webhook_events
```

Constraints principales:

- `cash_in_operations.idempotency_key` es `UNIQUE`;
- `wallets.user_id + currency` es `UNIQUE`;
- `ledger_entries.operation_id` es `UNIQUE`;
- `webhook_events.provider_event_id` es `UNIQUE`;
- `ledger_entries` referencia `cash_in_operations` y `wallets`;
- `webhook_events` referencia `cash_in_operations`.

Los montos se persisten como `DECIMAL(18,2)`.

## Tests

Scripts reales:

```bash
pnpm build
pnpm lint
pnpm test
pnpm test:integration
pnpm test:e2e
```

Cobertura por nivel:

- `pnpm test`: unit tests de DTOs, pipes, fingerprint, estados y provider simulado;
- `pnpm test:integration`: PostgreSQL real, constraints, concurrencia, settlement, wallet, ledger, webhooks y reconciliation;
- `pnpm test:e2e`: contratos HTTP de `POST /cash-in`, `POST /webhooks/payment` y validacion global.

## Decisiones Tecnicas

- PostgreSQL es el arbitro de concurrencia porque las garantias importantes deben vivir en una fuente durable y compartida.
- No se usa Redis para idempotencia porque una constraint unica en PostgreSQL protege mejor el invariant central del challenge.
- No se usan distributed locks; los inserts unicos, updates condicionales y transacciones cubren los casos actuales con menos superficie de fallo.
- `rejected` y `unknown` son estados conceptualmente distintos: un resultado incierto no significa rechazo financiero.
- El settlement es transaccional para que ledger, balance y completion cambien como una unidad.
- El payment provider esta abstraido porque representa una frontera externa real; el provider actual es simulado y deterministico.
- No se agregaron microservicios, queues ni workers porque el scope actual no los necesita.

## Uso De IA / Codex

El proyecto fue desarrollado incrementalmente mediante specs pequenas entregadas a Codex.

Las specs impusieron restricciones explicitas que guiaron el diseno:

- no usar idempotencia en memoria;
- no hacer retries ciegos de operaciones financieras;
- usar constraints y updates condicionales para concurrencia;
- mantener ledger, balance y completion dentro de una transaccion;
- diferenciar rechazo confirmado de resultado incierto;
- evitar sobrearquitectura;
- implementar una spec por vez.

Cada etapa fue validada con build, lint y tests antes de continuar. La documentacion describe el estado actual del codigo y no incluye funcionalidades planeadas que todavia no existen.

## Trade-Offs

Fuera del alcance actual, en produccion o a mayor escala se podria agregar:

- provider real con timeouts explicitos;
- scheduler o worker para reconciliation;
- observabilidad y metricas de operaciones pendientes;
- verificacion criptografica de webhooks si el provider la soporta;
- politicas de retry solo cuando exista una garantia de idempotencia del provider;
- estrategia operativa para escalar multiples instancias de la API.
