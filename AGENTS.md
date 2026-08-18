# Cash-In Challenge — Engineering Guidelines

## 1. Propósito de este archivo

Este archivo define las reglas permanentes de ingeniería que deben respetarse durante todo el desarrollo del challenge.

Estas instrucciones aplican a cualquier cambio realizado por Codex o cualquier otro agente de desarrollo.

Cada futura spec indicará qué funcionalidad implementar.

Este archivo define cómo debe implementarse.

Las reglas de este documento tienen prioridad sobre decisiones automáticas, convenciones inferidas o sugerencias arquitectónicas generadas por el agente.

Antes de modificar código, el agente debe leer este archivo completamente.

---

# 2. Objetivo del proyecto

Construir una solución Backend Senior para un flujo financiero de Wallet Cash-In.

El objetivo principal no es producir la mayor cantidad de código posible.

El objetivo es demostrar:

* correctness;
* criterio de arquitectura;
* idempotencia;
* manejo correcto de concurrencia;
* persistencia durable;
* manejo de estados;
* manejo seguro de operaciones financieras;
* resiliencia ante fallos;
* clean code;
* SOLID aplicado pragmáticamente;
* testabilidad;
* mantenibilidad;
* simplicidad;
* capacidad para explicar y defender cada decisión técnica.

La solución debe mantenerse intencionalmente pequeña.

Toda complejidad agregada debe responder a un requisito real del challenge.

---

# 3. Stack base

El stack definido para el proyecto es:

* Node.js;
* NestJS;
* TypeScript;
* PostgreSQL;
* Docker;
* Docker Compose;
* pnpm.

No cambiar estas tecnologías sin una razón explícita y aprobada en una spec posterior.

No agregar nuevas tecnologías simplemente porque podrían utilizarse en un sistema real de mayor escala.

---

# 4. Package manager

Utilizar exclusivamente:

```text
pnpm
```

Ejemplos:

```bash
pnpm install
pnpm add package-name
pnpm add -D package-name
pnpm test
pnpm lint
```

No generar:

```text
package-lock.json
yarn.lock
bun.lock
```

El lockfile esperado es:

```text
pnpm-lock.yaml
```

No mezclar package managers.

---

# 5. Scope funcional del challenge

El proyecto deberá resolver progresivamente, mediante specs independientes:

* endpoint `POST /cash-in`;
* header `Idempotency-Key`;
* creación de operaciones de cash-in;
* idempotencia persistente;
* idempotencia entre múltiples procesos;
* idempotencia entre múltiples pods;
* requests concurrentes;
* retries del cliente;
* integración simulada con un payment provider;
* provider success;
* provider rejection;
* provider timeout;
* resultado desconocido del payment provider;
* máquina de estados;
* persistencia de operaciones;
* webhooks del payment provider;
* webhooks duplicados;
* webhooks fuera de orden;
* concurrencia entre request y webhook;
* service restart durante una operación;
* fallos de infraestructura;
* actualización segura del wallet;
* race conditions sobre balance;
* ledger o mecanismo equivalente cuando corresponda;
* pruebas unitarias cuando aporten valor;
* pruebas de integración;
* pruebas de concurrencia;
* Docker;
* PostgreSQL;
* documentación técnica;
* README;
* explicación del uso de IA;
* explicación de decisiones corregidas o rechazadas al agente.

Estas funcionalidades se implementarán solamente cuando una spec lo solicite.

No anticiparlas.

---

# 6. Scope explícitamente excluido

No implementar salvo que una futura spec lo solicite expresamente:

* autenticación;
* autorización;
* JWT;
* OAuth;
* sesiones;
* usuarios;
* roles;
* permisos;
* API Gateway;
* frontend;
* GraphQL;
* microservicios;
* service mesh;
* Kubernetes;
* Kafka;
* RabbitMQ;
* EventBridge;
* CQRS;
* Event Sourcing;
* Redis;
* distributed locks;
* cron infrastructure compleja;
* observabilidad empresarial;
* tracing distribuido;
* circuit breakers genéricos;
* frameworks internos;
* librerías compartidas hipotéticas;
* multi-tenancy.

Que una tecnología sea útil en producción no significa que sea necesaria para este challenge.

---

# 7. Principio fundamental: simplicidad

Preferir siempre la solución más pequeña que mantenga las garantías necesarias.

Evitar:

```text
premature abstraction
premature optimization
speculative generality
overengineering
```

No crear una abstracción para un requisito hipotético.

No crear una capa que solamente delegue a otra capa sin agregar responsabilidad.

No crear interfaces solamente porque existe una clase.

No crear factories, strategies, repositories o adapters si todavía no existe una frontera o necesidad real.

Toda abstracción debe poder responder claramente:

> ¿Qué problema concreto del challenge resuelve?

Si la respuesta no es clara, probablemente no debe existir.

---

# 8. Idioma

Las specs, instrucciones y documentación interna pueden escribirse en español.

Todo el código fuente debe utilizar inglés.

Esto incluye:

* nombres de archivos;
* directorios;
* clases;
* interfaces;
* types;
* enums;
* variables;
* parámetros;
* métodos;
* funciones;
* propiedades;
* DTOs;
* controllers;
* services;
* modules;
* entities;
* repositories;
* ports;
* adapters;
* tablas;
* columnas;
* constraints;
* índices;
* nombres de migraciones cuando sea razonable;
* nombres de tests;
* mensajes técnicos.

No mezclar español e inglés dentro del código.

---

# 9. TypeScript

El proyecto debe utilizar TypeScript estricto.

No debilitar la configuración de TypeScript para evitar errores.

No desactivar reglas estrictas sin una razón técnica documentada.

## Reglas

Nunca utilizar:

```ts
any
```

Preferir:

```ts
unknown
```

cuando un valor realmente sea desconocido.

Evitar:

* type assertions inseguras;
* casts utilizados para ocultar errores de diseño;
* `as any`;
* non-null assertions innecesarias;
* tipos excesivamente genéricos.

Preferir tipos explícitos en:

* boundaries;
* DTOs;
* contratos externos;
* payment providers;
* resultados persistidos;
* estados;
* eventos;
* respuestas públicas.

Utilizar inferencia cuando el tipo sea obvio y seguro.

---

# 10. Inmutabilidad

Utilizar `readonly` cuando una propiedad no necesite cambiar.

Preferir estructuras inmutables cuando mejoren la seguridad del dominio.

No mutar objetos recibidos como argumentos salvo que exista una razón explícita.

Evitar efectos secundarios ocultos.

---

# 11. Naming conventions

Los nombres deben describir intención y dominio.

No utilizar abreviaturas innecesarias.

## Clases

Utilizar `PascalCase`.

Ejemplos:

```text
CashInController
CashInService
CashInModule
PaymentProvider
PaymentWebhookController
WalletService
```

## DTOs

Utilizar nombres explícitos.

Ejemplos:

```text
CreateCashInRequestDto
CashInResponseDto
PaymentWebhookDto
```

Evitar:

```text
CashInDto
RequestDto
DataDto
PayloadDto
```

cuando exista un nombre más preciso.

## Variables y métodos

Utilizar `camelCase`.

Ejemplos:

```text
operationId
idempotencyKey
providerReference
paymentMethod
requestHash
cashInOperation
existingOperation
```

## Booleanos

Cuando corresponda, utilizar prefijos semánticos:

```text
is
has
can
should
was
```

Ejemplos:

```text
isCompleted
hasExpired
canRetry
shouldReconcile
wasProcessed
```

Evitar:

```text
flag
statusFlag
valid
check
```

cuando pueda expresarse mejor.

---

# 12. Collections

Las colecciones deben usar nombres plurales.

Ejemplos:

```text
operations
webhookEvents
ledgerEntries
pendingOperations
```

No utilizar singular para representar arrays o collections.

---

# 13. Nombres prohibidos o desaconsejados

Evitar nombres genéricos cuando exista un término de dominio apropiado:

```text
data
obj
object
item
thing
info
stuff
manager
processor
handler
helper
utils
common
misc
base
result
responseData
```

Esto no significa que palabras como `result` nunca puedan utilizarse.

Significa que deben evitarse cuando oculten el significado real.

Preferir:

```text
cashInOperation
providerResponse
existingOperation
paymentResult
webhookEvent
```

---

# 14. Convenciones de archivos

Utilizar:

```text
kebab-case
```

Ejemplos:

```text
cash-in.controller.ts
cash-in.service.ts
cash-in.module.ts
create-cash-in-request.dto.ts
cash-in-response.dto.ts
payment-provider.ts
payment-webhook.controller.ts
```

Mantener los suffixes convencionales de NestJS:

```text
.controller.ts
.service.ts
.module.ts
.dto.ts
.spec.ts
.e2e-spec.ts
```

No utilizar:

```text
cashInService.ts
CashInService.ts
cash_in_service.ts
```

---

# 15. Convenciones de directorios

Los directorios utilizan:

```text
kebab-case
```

Los módulos deben organizarse por funcionalidad o dominio.

Preferir eventualmente estructuras como:

```text
src/
    cash-in/
    payment-provider/
    webhooks/
    wallet/
```

si esas responsabilidades realmente existen.

No crear carpetas vacías anticipando futuras funcionalidades.

No crear árboles de directorios profundos sin necesidad.

Evitar estructuras como:

```text
controllers/
services/
repositories/
interfaces/
utils/
helpers/
common/
```

a nivel global si terminan mezclando dominios diferentes.

Preferir cohesión funcional.

---

# 16. Convenciones NestJS

Seguir las convenciones naturales de NestJS.

Utilizar:

* modules;
* controllers;
* providers;
* dependency injection;
* decorators estándar;
* DTOs cuando representen contratos HTTP.

No intentar convertir NestJS en otro framework mediante abstracciones innecesarias.

---

# 17. Controllers

Los controllers deben permanecer delgados.

Un controller puede:

* definir rutas;
* recibir requests;
* extraer headers;
* extraer params;
* extraer body;
* invocar validación HTTP;
* llamar una dependencia de aplicación;
* transformar apropiadamente el resultado en una respuesta HTTP cuando sea necesario.

Un controller NO debe:

* ejecutar queries SQL;
* acceder directamente a PostgreSQL;
* implementar idempotencia;
* gestionar locks;
* cambiar balances;
* implementar transacciones;
* decidir transiciones financieras;
* llamar directamente al proveedor externo;
* implementar retries;
* implementar reconciliation;
* decidir reglas de concurrencia.

Ejemplo conceptual:

```text
HTTP
 ↓
Controller
 ↓
Application logic
```

No:

```text
HTTP
 ↓
Controller
 ├── database
 ├── provider
 ├── wallet
 ├── retry
 └── state machine
```

---

# 18. Services

No utilizar `Service` como contenedor genérico de cualquier comportamiento.

Cada service debe tener una responsabilidad coherente.

Evitar clases gigantes como:

```text
CashInService
```

si eventualmente comienza a encargarse simultáneamente de:

* HTTP;
* persistencia;
* webhooks;
* payment provider;
* wallet;
* reconciliation;
* logging;
* mapping.

Dividir solamente cuando las responsabilidades reales lo requieran.

No dividir por anticipación.

---

# 19. SOLID

Aplicar SOLID pragmáticamente.

SOLID no significa crear muchas clases.

SOLID no significa crear una interface por cada service.

SOLID no significa implementar Clean Architecture completa.

---

# 20. Single Responsibility Principle

Una clase debe tener una responsabilidad principal claramente identificable.

Preguntarse:

> ¿Por qué podría cambiar esta clase?

Si existen múltiples motivos independientes, evaluar separación.

Pero evitar fragmentar comportamiento cohesionado solamente para producir clases pequeñas.

---

# 21. Open/Closed Principle

Diseñar fronteras extensibles cuando realmente exista variabilidad.

Ejemplo esperado:

El payment provider representa una integración externa que podría tener distintas implementaciones.

Esto sí puede justificar una abstracción.

No crear strategies para comportamientos que solamente tienen una variante.

---

# 22. Liskov Substitution Principle

Las implementaciones de un contrato deben mantener sus garantías.

Si existe un futuro:

```text
PaymentProvider
```

cualquier implementación debe conservar correctamente la semántica de:

* success;
* rejection;
* unknown result;
* provider reference.

No devolver comportamientos incompatibles bajo la misma abstracción.

---

# 23. Interface Segregation Principle

Crear contratos pequeños y específicos.

Evitar:

```text
PaymentService
```

con veinte métodos no relacionados.

Preferir límites cohesivos.

No obligar a una implementación a depender de operaciones que no necesita.

---

# 24. Dependency Inversion Principle

Las reglas de negocio no deben depender directamente de infraestructura externa cuando exista una frontera real.

El payment provider es una frontera externa clara.

La lógica de cash-in no debe quedar acoplada a detalles concretos como:

```text
StripeSdk
FakePaymentHttpClient
SpecificProviderApi
```

cuando llegue el momento de implementarlo.

La abstracción debe expresar comportamiento de dominio/aplicación, no detalles del SDK.

---

# 25. No interfaces ceremoniales

No crear automáticamente:

```text
ICashInService
ICashInRepository
IWalletService
```

solamente porque existe:

```text
CashInService
CashInRepository
WalletService
```

Una interface necesita una razón real.

Por ejemplo:

* external boundary;
* multiple implementations;
* test substitution where appropriate;
* architectural dependency inversion.

---

# 26. Clean Code

Priorizar código que pueda entenderse rápidamente.

Una persona revisando el challenge debe poder comprender el flujo sin navegar decenas de archivos.

Reglas:

* funciones con propósito claro;
* nombres semánticos;
* control flow simple;
* dependencias explícitas;
* evitar nesting excesivo;
* preferir early returns cuando mejoren claridad;
* evitar side effects inesperados;
* eliminar dead code;
* eliminar imports no utilizados;
* no dejar TODOs sin explicación;
* no dejar código comentado;
* no duplicar reglas importantes.

---

# 27. Comentarios

No agregar comentarios que repitan el código.

Malo:

```ts
// Set status to completed
operation.status = completed;
```

Los comentarios son aceptables cuando expliquen:

* una decisión financiera no evidente;
* una garantía de concurrencia;
* una razón de idempotencia;
* una limitación del proveedor;
* una decisión de arquitectura que podría parecer extraña sin contexto.

Preferir nombres correctos antes que comentarios.

---

# 28. Magic values

Evitar magic strings y magic numbers.

Especialmente en:

* estados;
* event types;
* currencies;
* timeouts;
* códigos del proveedor;
* nombres de headers;
* límites.

Utilizar enum, constant o typed union cuando realmente represente un concepto estable.

No crear archivos gigantes de constantes globales.

Mantener las constantes cerca del dominio que las utiliza.

---

# 29. Estados

El cash-in tendrá una máquina de estados explícita.

No definir todavía estados adicionales que una spec no haya aprobado.

Toda transición futura debe tener:

* origen válido;
* destino válido;
* evento o condición que la causa;
* semántica clara;
* protección contra transiciones inválidas.

Los estados terminales no deben degradarse debido a eventos viejos.

Nunca actualizar estados arbitrariamente desde múltiples lugares sin una regla central comprensible.

---

# 30. Regla financiera fundamental

Nunca asumir:

```text
timeout == payment failed
```

Un timeout significa que nuestro sistema no recibió una respuesta concluyente.

El proveedor podría haber:

* recibido el request;
* procesado el request;
* ejecutado el cobro;
* perdido solamente la respuesta de red.

Por lo tanto, el sistema debe diferenciar:

```text
confirmed failure
```

de:

```text
unknown result
```

Nunca convertir automáticamente una excepción de red en un rechazo financiero confirmado.

---

# 31. Retry safety

Nunca realizar retries automáticos indiscriminados sobre una operación financiera potencialmente no idempotente.

Antes de reintentar un cobro debe existir una garantía concreta que vuelva seguro ese retry.

Ejemplos posibles:

* idempotency key soportada por el proveedor;
* operación consultable mediante referencia;
* garantía contractual equivalente.

Si el resultado de un cobro anterior es desconocido y no existe garantía de idempotencia del proveedor:

```text
DO NOT CHARGE AGAIN BLINDLY
```

Preferir reconciliación.

---

# 32. Idempotencia

La idempotencia es una garantía del sistema, no un simple `if`.

Debe sobrevivir:

* múltiples HTTP requests;
* client retries;
* requests simultáneos;
* múltiples procesos Node;
* múltiples instancias NestJS;
* múltiples containers;
* múltiples pods;
* service restart.

Por lo tanto, nunca utilizar como única garantía:

```text
Map
Set
array
global variable
singleton memory
local mutex
process memory
```

La fuente de verdad de la idempotencia debe ser durable y compartida.

---

# 33. Idempotency-Key

Cuando se implemente, el `Idempotency-Key` deberá representar una única operación lógica.

No basta con comprobar que la key existe.

Debe analizarse también el caso:

```text
same key + different request
```

Este caso no debe tratarse silenciosamente como el mismo request.

La semántica exacta será definida en su spec.

---

# 34. Concurrencia

No resolver concurrencia con:

```text
read
if not exists
insert
```

asumiendo que dos requests no ocurrirán simultáneamente.

Los invariantes importantes deben protegerse mediante mecanismos atómicos.

Preferir cuando corresponda:

* constraints;
* atomic writes;
* transactions;
* conditional updates;
* row-level locking cuando sea realmente necesario.

No utilizar locks pesados cuando un constraint de base de datos resuelva correctamente el problema.

---

# 35. Race conditions

Pensar explícitamente en escenarios como:

```text
Request A
Request B

A reads
B reads
A writes
B writes
```

Nunca asumir ejecución secuencial en operaciones financieras.

Particularmente sensibles:

* idempotency;
* wallet balance;
* ledger insertion;
* webhook handling;
* operation completion.

---

# 36. PostgreSQL

PostgreSQL será la base de datos relacional del proyecto.

Utilizar sus garantías cuando ayuden a proteger invariantes.

Preferir garantías estructurales sobre lógica frágil de aplicación.

Ejemplos:

```text
PRIMARY KEY
FOREIGN KEY
UNIQUE
NOT NULL
CHECK
transaction
atomic update
```

Toda constraint debe tener un propósito claro.

---

# 37. Naming de PostgreSQL

Utilizar:

```text
snake_case
```

para objetos físicos de PostgreSQL.

Tablas en plural.

Ejemplos:

```text
cash_in_operations
webhook_events
wallets
ledger_entries
```

Columnas:

```text
id
idempotency_key
operation_id
user_id
provider_reference
provider_status
created_at
updated_at
```

Foreign keys:

```text
user_id
operation_id
wallet_id
```

No utilizar:

```text
userId
operationId
createdAt
```

como nombres físicos de columnas.

---

# 38. Naming entre TypeScript y PostgreSQL

TypeScript:

```text
camelCase
```

PostgreSQL:

```text
snake_case
```

Ejemplo:

```text
TypeScript:
idempotencyKey

PostgreSQL:
idempotency_key
```

El mapping debe ser explícito cuando la herramienta de persistencia lo requiera.

No sacrificar las convenciones de una capa para imitar las de otra.

---

# 39. Identificadores

Preferir UUID para identificadores principales de entidades del dominio.

Ejemplo:

```text
operationId
```

No utilizar identificadores incrementales solamente por comodidad si pueden exponerse fuera del sistema.

Una futura spec puede concretar la estrategia exacta.

---

# 40. Dinero

El dinero requiere tratamiento especial.

Nunca utilizar floating point como representación financiera durable.

No persistir dinero como:

```text
FLOAT
REAL
DOUBLE PRECISION
```

Preferir una representación exacta como:

```text
NUMERIC
DECIMAL
```

o unidades menores enteras si una futura spec decide esa estrategia.

No realizar cálculos monetarios críticos utilizando JavaScript `number` de manera que pueda introducir precisión binaria.

Evitar:

```ts
0.1 + 0.2
```

como base de lógica financiera.

La estrategia monetaria concreta deberá ser consistente en todo el sistema.

---

# 41. Currency

No asumir que cualquier string representa una currency válida.

La validación deberá implementarse en la spec correspondiente.

No agregar una librería completa de FX porque el challenge no lo necesita.

No implementar conversión de monedas.

---

# 42. Transactions

Utilizar transacciones cuando múltiples operaciones deban ocurrir de forma atómica.

Especialmente cuando exista una relación entre:

```text
operation state
ledger entry
wallet balance
```

Nunca dejar un flujo financiero susceptible a:

```text
ledger inserted
process crashes
wallet not updated
```

si ambos cambios representan una única unidad lógica.

La transacción concreta deberá diseñarse cuando lleguemos a esa spec.

---

# 43. Wallet balance

El balance es un dato crítico.

No implementar:

```text
read current balance
calculate in Node
write new balance
```

si múltiples operaciones concurrentes pueden provocar lost updates.

Preferir operaciones atómicas de base de datos o una estrategia transaccional apropiada.

El balance nunca debe incrementarse dos veces debido a:

* retry;
* webhook duplicado;
* concurrent webhook;
* service restart;
* client retry.

---

# 44. Ledger

Si una futura spec introduce ledger, su objetivo debe ser proteger trazabilidad e invariantes financieras.

No crear un ledger solamente por estética arquitectónica.

Una operación financiera completada no debe generar múltiples créditos equivalentes.

Debe existir una garantía durable que evite duplicidad.

---

# 45. Payment Provider

El payment provider representa una frontera externa.

La lógica de aplicación no debe depender de detalles irrelevantes de su implementación.

Cuando se implemente, distinguir claramente:

* success;
* confirmed rejection;
* timeout;
* network error;
* unknown result.

No encapsular todos estos casos bajo:

```text
throw Error
```

si eso elimina semántica importante.

---

# 46. Mock Payment Provider

El challenge puede utilizar un proveedor simulado.

El mock debe ser suficientemente realista para probar los escenarios requeridos.

No convertirlo en un simple método que siempre devuelve success.

Debe poder simular cuando corresponda:

* success;
* failure;
* timeout;
* delayed response.

No añadir comportamientos que el challenge no necesite.

---

# 47. Webhooks

Los webhooks son input externo.

Nunca confiar ciegamente en ellos.

Cuando se implementen deben contemplarse:

* duplicados;
* eventos tardíos;
* eventos fuera de orden;
* operation not found;
* evento procesado previamente;
* concurrencia con otro webhook;
* concurrencia con el request original.

Un webhook debe ser procesable de manera idempotente.

---

# 48. Webhook deduplication

No asumir:

```text
provider sends event once
```

Si el proveedor tiene un identificador único de evento, utilizarlo cuando la spec lo determine.

La deduplicación debe persistir.

No utilizar memoria local.

---

# 49. Out-of-order events

Los eventos pueden llegar fuera de orden.

Ejemplo:

```text
completed
processing
```

El segundo evento no debe necesariamente hacer retroceder una operación ya completada.

Las transiciones deben validar el estado actual antes de aplicar cambios.

Si el proveedor ofrece:

```text
sequence
version
timestamp
```

podrá evaluarse su uso.

No inventar estos campos si el contrato no los define.

---

# 50. Webhook security

No inventar un esquema de webhook signature si el challenge o provider simulado no define uno.

No crear claves falsas o algoritmos arbitrarios para aparentar seguridad.

Sí tratar el webhook como input no confiable y validar su estructura.

Si una futura spec define una firma:

* verificarla antes de procesar;
* usar comparación segura cuando corresponda;
* guardar secrets en variables de entorno.

---

# 51. Seguridad

La seguridad debe aplicarse de manera proporcional al scope.

No implementar autenticación o autorización porque no forman parte del challenge.

Sí implementar buenas prácticas básicas.

---

# 52. Input validation

Todo input externo debe validarse.

Incluye:

* body;
* headers relevantes;
* UUIDs;
* amount;
* currency;
* payment method;
* webhook payload.

No confiar en TypeScript para validación runtime.

TypeScript desaparece en runtime.

---

# 53. Validation boundaries

Realizar validación en boundaries.

Ejemplo:

```text
HTTP request
   ↓
DTO validation
   ↓
trusted application input
```

No repetir la misma validación arbitrariamente en múltiples capas.

Las invariantes de dominio críticas pueden tener protección adicional.

---

# 54. Secrets

Nunca hardcodear:

* passwords;
* database credentials reales;
* provider secrets;
* API keys.

Utilizar environment variables.

Los valores de desarrollo pueden definirse mediante configuración Docker apropiada.

No commitear secretos reales.

---

# 55. Logging

No loggear información sensible innecesaria.

Evitar logs completos de:

* payment payloads;
* credentials;
* secrets;
* authorization headers;
* información financiera sensible que no sea necesaria.

Los logs deben ser útiles para debugging sin comprometer datos.

---

# 56. Error responses

No devolver al cliente:

* stack traces;
* SQL errors;
* nombres internos de tablas;
* connection strings;
* excepciones completas de infraestructura;
* detalles internos del provider que no deban exponerse.

Traducir errores a respuestas HTTP coherentes cuando corresponda.

---

# 57. SQL safety

Nunca construir queries SQL concatenando input externo.

Utilizar:

* ORM;
* query builder;
* parameterized queries.

Si se utiliza SQL manual:

```text
parameters must be bound
```

---

# 58. Error handling

No utilizar un único catch para convertir cualquier error en:

```text
FAILED
```

Distinguir al menos conceptualmente:

```text
validation error
business rejection
provider confirmed failure
provider unknown result
persistence failure
unexpected infrastructure error
```

Una excepción técnica no siempre equivale a una transición válida de negocio.

---

# 59. Exception swallowing

Nunca hacer:

```ts
try {
    ...
} catch {
    return;
}
```

si se pierde información importante.

No ocultar errores para conseguir que los tests pasen.

Los errores inesperados deben permanecer observables.

---

# 60. HTTP semantics

Utilizar códigos HTTP coherentes con el resultado.

No responder siempre:

```text
200 OK
```

a cualquier escenario.

La semántica exacta de cada endpoint deberá definirse en su spec.

Mantener consistencia entre:

* validation errors;
* conflicts;
* successful creation;
* existing idempotent result;
* provider pending/unknown;
* internal failure.

---

# 61. DTOs

Los DTOs representan contratos externos.

No reutilizar automáticamente modelos de persistencia como DTOs.

No exponer campos internos accidentalmente.

Un DTO debe contener solamente los campos pertinentes al boundary correspondiente.

---

# 62. Domain leakage

No permitir que detalles de infraestructura se filtren innecesariamente hacia las capas superiores.

Ejemplo:

La API no debería necesitar entender errores específicos del driver PostgreSQL.

Traducir esos detalles donde corresponda.

---

# 63. Testing strategy

Los tests deben demostrar las garantías del diseño.

Priorizar comportamiento observable.

No escribir tests solamente para incrementar coverage.

Coverage no reemplaza tests significativos.

---

# 64. Unit tests

Utilizar unit tests cuando permitan probar una regla de manera rápida y aislada.

Ejemplos futuros:

* valid state transitions;
* request hash behavior;
* mapping de provider result.

No mockear absolutamente todo solamente para llamar un método trivial.

---

# 65. Integration tests

Las garantías dependientes de PostgreSQL deben probarse contra PostgreSQL real cuando corresponda.

Especialmente:

* UNIQUE constraints;
* transactions;
* concurrent inserts;
* balance updates;
* idempotency;
* duplicate prevention.

No utilizar una base de datos in-memory diferente si su semántica puede ocultar problemas reales de PostgreSQL.

---

# 66. E2E tests

Utilizar E2E cuando sea útil validar:

```text
HTTP
 ↓
NestJS
 ↓
database
```

Los escenarios críticos del challenge deben poder demostrarse.

---

# 67. Concurrency tests

Cuando se pruebe concurrencia, ejecutar operaciones realmente concurrentes.

Correcto:

```ts
await Promise.all([
    requestA(),
    requestB(),
    requestC(),
]);
```

cuando corresponda al escenario.

Incorrecto como prueba de concurrencia:

```ts
await requestA();
await requestB();
await requestC();
```

Los tests deben intentar revelar race conditions reales.

---

# 68. Tests mínimos esperados durante el proyecto

Las futuras specs deberán terminar cubriendo, como mínimo:

```text
cash-in success
provider confirmed failure
provider timeout / unknown result
same Idempotency-Key
same Idempotency-Key concurrently
same key with incompatible payload
duplicate webhook
out-of-order webhook
concurrent webhook processing
wallet credited once
multiple valid cash-ins
service-safe persistence behavior
```

No implementar estos tests antes de que su funcionalidad exista.

---

# 69. Test naming

Los nombres de tests deben describir comportamiento.

Preferir:

```text
should return the existing operation when the idempotency key is reused
```

sobre:

```text
test cash in
```

Preferir formato:

```text
should <expected behavior> when <condition>
```

cuando resulte natural.

---

# 70. Test data

Utilizar datos claros.

No generar fixtures gigantes innecesarios.

Evitar valores ambiguos.

No depender de orden de ejecución entre tests.

Cada test debe ser aislable.

---

# 71. Docker

Docker será parte de la solución.

Docker debe permitir levantar las dependencias necesarias localmente de manera reproducible.

No agregar containers innecesarios.

Inicialmente el ecosistema esperado puede incluir:

```text
application
postgres
```

La spec correspondiente decidirá si la aplicación también se ejecuta mediante Docker durante desarrollo.

---

# 72. Docker Compose

Mantener `docker-compose.yml` o `compose.yml` pequeño y legible.

No agregar:

* Redis;
* Kafka;
* monitoring;
* dashboards;
* message brokers;

si no existe un requisito.

Utilizar health checks cuando aporten valor real.

---

# 73. Docker images

Utilizar versiones explícitas y razonables.

Evitar:

```text
latest
```

cuando pueda comprometer reproducibilidad.

Mantener las imágenes simples.

---

# 74. Dockerfile

Cuando se implemente:

* evitar dependencias innecesarias;
* mantener build reproducible;
* utilizar una versión estable de Node compatible con el proyecto;
* respetar pnpm;
* no copiar secrets;
* utilizar `.dockerignore`.

No optimizar prematuramente con configuraciones complejas.

---

# 75. Environment configuration

La configuración debe provenir de environment variables cuando corresponda.

Ejemplos:

```text
DATABASE_URL
PORT
PAYMENT_PROVIDER_TIMEOUT
```

No inventar variables hasta que sean necesarias.

Mantener `.env.example` sin secrets reales cuando se introduzca configuración.

---

# 76. Persistence library

No asumir automáticamente Prisma, TypeORM, Drizzle u otra herramienta si todavía no fue decidida por una spec.

Cuando se elija una herramienta:

* justificarla;
* mantenerla consistente;
* no mezclar ORMs;
* no agregar repository abstractions innecesarias encima del ORM salvo que aporten una frontera real.

---

# 77. Database migrations

Todos los cambios estructurales deben realizarse mediante migraciones reproducibles.

No depender de cambios manuales en PostgreSQL.

Una persona debe poder clonar el repositorio y reconstruir la base de datos.

---

# 78. Constraints

Los invariantes importantes deben respaldarse en PostgreSQL cuando sea posible.

Ejemplos futuros:

```text
unique idempotency key
unique webhook event
unique financial credit per operation
```

La existencia exacta de cada constraint será definida por su spec.

No crear constraints arbitrarias.

---

# 79. Indexes

Agregar índices únicamente cuando exista:

* constraint que lo genere;
* patrón de consulta relevante;
* necesidad demostrable.

No crear índices preventivamente para todas las columnas.

---

# 80. Dates

Utilizar timestamps consistentes.

Preferir timestamps generados por la base de datos cuando representen eventos persistidos.

Mantener claridad sobre:

```text
createdAt
updatedAt
```

No agregar campos temporales que no tengan uso.

---

# 81. Timezones

Persistir timestamps de manera no ambigua.

No basar reglas importantes en timezone local del servidor.

La estrategia exacta dependerá de la herramienta elegida.

---

# 82. External provider timeout

Los timeouts deben ser explícitos.

No permitir requests externos sin timeout cuando llegue el momento de implementar el provider.

El timeout no debe confundirse con failure.

Debe existir una representación clara del resultado incierto.

---

# 83. Reconciliation

La reconciliación podrá utilizarse para resolver operaciones cuyo resultado sea desconocido.

No construir todavía una infraestructura compleja.

Cuando sea necesaria, preferir la solución mínima que permita demostrar el concepto.

La reconciliación debe ser segura para ejecutarse múltiples veces.

---

# 84. Exactly-once semantics

No afirmar que existe "exactly once" en un sistema distribuido sin explicar las garantías reales.

Preferir explicar:

* idempotent processing;
* at-least-once delivery;
* unique constraints;
* transactional effects;
* deduplication.

Ser técnicamente preciso.

---

# 85. Observabilidad

No construir una plataforma de observabilidad.

Sí utilizar logs útiles donde una spec lo requiera.

No agregar:

* Prometheus;
* Grafana;
* OpenTelemetry;
* ELK;

sin un requisito.

Puede documentarse qué se agregaría en producción sin implementarlo.

---

# 86. Performance

Correctness tiene prioridad sobre micro-optimizaciones.

No introducir cache antes de necesitarlo.

No sacrificar invariantes financieras por reducir una query.

El diseño debe ser razonablemente eficiente sin volverse complejo.

---

# 87. Redis

No agregar Redis por defecto.

Redis no será la fuente de verdad financiera.

Si en alguna spec futura se propone Redis, explicar:

* qué problema resuelve;
* qué sucede si Redis cae;
* qué garantía sigue viviendo en PostgreSQL.

Nunca utilizar Redis simplemente para "hacer idempotencia" si PostgreSQL ya puede garantizar el invariant necesario.

---

# 88. Distributed locks

Evitar distributed locks mientras una constraint, transacción o conditional write pueda resolver el problema.

Los locks distribuidos introducen:

* expiración;
* ownership;
* network partitions;
* failure modes adicionales.

Agregar solamente con justificación fuerte.

---

# 89. Dependency policy

Antes de instalar un package:

1. verificar que sea necesario;
2. comprobar que no exista una solución estándar del stack;
3. considerar el costo de mantenimiento;
4. evitar paquetes para funcionalidades triviales.

No instalar librerías solamente para ahorrar pocas líneas de código.

---

# 90. Formatting

Respetar la configuración existente del repositorio.

No introducir un segundo formatter.

Cuando exista Prettier, utilizarlo.

No aplicar reformateos masivos de archivos no relacionados.

---

# 91. Lint

No deshabilitar reglas globalmente para conseguir que lint pase.

Si una regla genera un conflicto real:

* entender el motivo;
* resolver el código;
* justificar cualquier excepción mínima.

No llenar código con:

```text
eslint-disable
```

sin necesidad.

---

# 92. Build

Toda spec que modifique código TypeScript debe verificar cuando corresponda:

```bash
pnpm build
```

No declarar una tarea terminada si el proyecto no compila.

---

# 93. Commands

El agente debe ejecutar realmente los comandos que diga haber ejecutado.

Nunca inventar resultados.

Si un comando falla:

* informar el fallo;
* explicar brevemente la causa;
* corregirlo si está dentro del scope;
* volver a ejecutarlo.

---

# 94. Cambios pequeños

Cada spec debe producir el conjunto mínimo de cambios necesario.

No aprovechar una spec para:

* reorganizar todo el proyecto;
* renombrar módulos no relacionados;
* actualizar dependencias sin necesidad;
* introducir funcionalidades futuras.

Mantener diffs pequeños y revisables.

---

# 95. No anticipar specs

Regla estricta:

```text
DO NOT IMPLEMENT FUTURE SPECS
```

Si una tarea solicita solamente Docker:

No implementar cash-in.

Si solicita solamente modelo de datos:

No implementar controller.

Si solicita solamente controller:

No implementar webhook.

Aunque parezca "más eficiente" hacerlo de una sola vez.

El desarrollo será deliberadamente incremental.

---

# 96. Inspección previa

Antes de realizar cambios, Codex debe:

1. leer `AGENTS.md`;
2. inspeccionar la estructura relevante;
3. revisar archivos afectados;
4. revisar configuraciones existentes;
5. verificar dependencias actuales;
6. comprender la spec actual.

No sobrescribir configuraciones sin inspeccionarlas.

---

# 97. No suposiciones silenciosas

Si una spec contiene ambigüedad que afecta una decisión importante:

* no inventar silenciosamente;
* señalar el supuesto;
* elegir solamente una opción razonable cuando pueda hacerse sin riesgo;
* detenerse si la decisión altera significativamente arquitectura o contrato.

---

# 98. Scope discipline

Si durante una tarea se detecta un problema fuera del scope:

No arreglarlo automáticamente salvo que:

* impida completar la tarea actual;
* sea un error crítico introducido previamente.

Informarlo separadamente.

---

# 99. Git discipline

No ejecutar:

```text
git reset --hard
git clean -fd
git checkout .
```

ni otros comandos destructivos.

No eliminar trabajo existente del usuario.

No reescribir historia Git.

No realizar commits salvo solicitud explícita.

---

# 100. Existing code

No asumir que el código existente es correcto.

Revisarlo antes de extenderlo.

Pero tampoco refactorizar código correcto solamente por preferencias personales.

---

# 101. AI-generated code

Todo código generado debe ser revisado conceptualmente antes de considerarse terminado.

Codex no debe asumir que su primera propuesta es la solución correcta.

Antes de finalizar una spec debe comprobar:

```text
Does this satisfy the requirement?
Is there a race condition?
Does this work with multiple instances?
Can this duplicate money?
What happens if the process crashes?
What happens if PostgreSQL rejects the write?
What happens if the provider response is unknown?
Am I relying on process-local state?
Am I adding unnecessary complexity?
```

No todas estas preguntas aplicarán a todas las specs, pero deben considerarse cuando sean relevantes.

---

# 102. Challenge-first decisions

Ante dos soluciones técnicamente válidas, preferir la que:

1. satisface claramente el challenge;
2. es más sencilla;
3. es más fácil de testear;
4. es más fácil de defender;
5. tiene menos failure modes;
6. utiliza garantías estándar de PostgreSQL y NestJS.

---

# 103. README final

El README final deberá permitir:

* entender el problema;
* levantar el proyecto;
* levantar PostgreSQL;
* ejecutar migraciones;
* ejecutar la aplicación;
* ejecutar tests;
* entender la arquitectura;
* entender la estrategia de idempotencia;
* entender concurrencia;
* entender estados;
* entender retries;
* entender timeout del provider;
* entender webhooks;
* entender decisiones financieras;
* entender trade-offs;
* entender qué se haría diferente a mayor escala.

No crear el README completo hasta la spec correspondiente.

---

# 104. Documentación del uso de IA

El challenge requiere demostrar criterio al utilizar IA.

Durante el desarrollo debe mantenerse trazabilidad suficiente para explicar:

* qué se pidió al agente;
* qué decisiones tomó;
* qué propuestas fueron rechazadas;
* qué código tuvo que corregirse;
* qué riesgos se detectaron;
* qué simplificaciones se realizaron.

El README final debe mencionar ejemplos reales.

No inventar correcciones ficticias.

---

# 105. Ejemplos de decisiones que deben cuestionarse

Si Codex propone en algún momento:

```text
in-memory idempotency
```

debe rechazarse para un escenario multi-instancia.

Si propone:

```text
retry every failed charge
```

debe analizarse el riesgo de doble cobro.

Si propone:

```text
webhooks always arrive once
```

debe rechazarse.

Si propone:

```text
read balance + calculate + write
```

debe analizarse race condition.

Si propone:

```text
mark FAILED on any exception
```

debe analizarse timeout ambiguo.

Si propone:

```text
Redis because distributed system
```

debe exigir una necesidad concreta.

---

# 106. Definition of Done de cada spec

Una spec solamente se considera terminada cuando:

* implementa exactamente lo solicitado;
* no implementa funcionalidades futuras;
* compila;
* lint pasa cuando aplique;
* tests relevantes pasan cuando existan;
* los nombres respetan las convenciones;
* no utiliza `any`;
* no introduce warnings innecesarios;
* no introduce dependencias injustificadas;
* no rompe specs anteriores;
* los cambios son mínimos y revisables.

---

# 107. Reporte obligatorio al terminar cada spec

Al finalizar cada tarea, Codex debe responder con:

## Archivos creados

Lista exacta.

## Archivos modificados

Lista exacta.

## Archivos eliminados

Lista exacta.

Si no hubo archivos en alguna categoría, indicarlo.

## Implementación

Resumen breve de lo realizado.

## Decisiones

Decisiones técnicas relevantes.

## Validaciones ejecutadas

Indicar exactamente qué comandos fueron ejecutados.

Ejemplo:

```text
pnpm lint
pnpm build
pnpm test
```

Incluir resultado real.

## Problemas encontrados

Indicar cualquier error, limitación o asunto pendiente.

No ocultar problemas.

---

# 108. Prohibiciones para Codex

No realizar ninguna de las siguientes acciones salvo instrucción explícita:

```text
- implementar funcionalidades futuras;
- instalar dependencias innecesarias;
- cambiar package manager;
- desactivar strict TypeScript;
- utilizar any;
- agregar autenticación;
- agregar Redis;
- agregar message brokers;
- crear microservicios;
- cambiar PostgreSQL;
- introducir mocks que oculten comportamiento incorrecto;
- deshabilitar tests;
- borrar tests fallidos;
- ignorar lint mediante disables globales;
- modificar archivos no relacionados;
- ejecutar comandos Git destructivos;
- realizar commits;
- afirmar que algo pasó sin haber ejecutado la validación.
```

---

# 109. Principio final

Este challenge debe poder defenderse con una arquitectura sencilla.

La prioridad será siempre:

```text
Correctness
    ↓
Financial safety
    ↓
Idempotency
    ↓
Concurrency safety
    ↓
Clarity
    ↓
Maintainability
    ↓
Simplicity
```

No optimizar para demostrar cuántos patrones de arquitectura conocemos.

Optimizar para demostrar que sabemos cuándo utilizarlos y cuándo no.

---

# 110. Regla de trabajo incremental

A partir de este archivo:

Cada nueva funcionalidad será definida mediante una spec independiente.

El agente debe:

```text
READ AGENTS.md
        ↓
READ CURRENT SPEC
        ↓
INSPECT REPOSITORY
        ↓
IMPLEMENT ONLY CURRENT SPEC
        ↓
RUN VALIDATIONS
        ↓
REPORT CHANGES
        ↓
STOP
```

No continuar automáticamente con la siguiente spec.

Esperar siempre una nueva instrucción.
