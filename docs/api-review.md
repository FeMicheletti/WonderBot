# HTTP API implementation review

This review accompanies `openapi.yaml` and records the implemented contract,
verification evidence and remaining limitations. Documentation is in English;
the Portuguese error strings remain unchanged because they are actual payloads.

## Delivered files

| File | Change |
| --- | --- |
| `docs/openapi.yaml` | Self-contained OpenAPI 3.0.3 contract, version `2.0.0`, with three operations, authentication, business rules, schemas and synthetic examples. |
| `redocly.yaml` | Recommended strict lint configuration, with two documented style exceptions and explicit example validation. |
| `package.json` | `docs:validate` script and exact development dependency `@redocly/cli@2.88.0`. |
| `README.md` | Validation, Apidog import, mock/contract testing guidance and maintenance workflow. |
| `docs/api-review.md` | This implementation review and handover report. |

No backend source, HTTP route, runtime behavior, Discord command or deployment
architecture was changed for this documentation task. No Swagger UI or public
documentation endpoint was added. The existing npm convention ignores the local
`package-lock.json`; its ignore rule was preserved. The specification and tooling
configuration are ordinary repository files intended to be committed together
with the source; this task does not create a Git commit.

## Source analysis and scope

The service is a TypeScript Discord bot using `discord.js`, with module-specific
commands and services. HTTP is implemented directly with Node's `node:http`;
there is no Express/Fastify controller or middleware layer. Relevant sources:

| Source | Contract responsibility |
| --- | --- |
| `src/index.ts` | Bootstrap, environment loading, Discord login and HTTP startup after the first `ready` event. |
| `src/app/client.ts` | Discord client, gateway intents and partials. |
| `src/app/wonder-http-api.ts` | All HTTP routes, exact URL/method matching, authentication, readiness checks, JSON parsing, size limit, headers and exception-to-status mappings. |
| `src/modules/integrations/services/wonder-dm.service.ts` | DM payload type, validation, embed construction, optional diagnostic guild lookups, user lookup, mention policy and delivery response. |
| `src/modules/integrations/services/wonder-guild-message.service.ts` | Guild payload type, validation, allowlists, target lookups, permissions, mentions, embed construction, business errors and delivery response. |
| `src/config/env.ts` | Required startup variables and debug flag. |
| `src/app/wonder-watchdog.ts` | Discord readiness monitoring and process restarts; it does not expose another HTTP endpoint. |
| `src/app/commandLoader.ts`, `src/app/eventLoader.ts` | Discord command/event discovery, separate from the HTTP routing surface. |
| `src/modules/admin/services/admin-auth.service.ts`, `src/modules/admin/commands/health.command.ts`, `src/modules/admin/services/health.service.ts` | Discord command authorization and the separate `/health` slash command; neither adds HTTP routes or HTTP authorization. |
| `src/shared/errors/app.error.ts` | General application error type; it is not used to map HTTP failures here. |
| `package.json`, `tsconfig.json`, `dockerfile`, `docker-entrypoint.wonder.sh` | Version, npm/build conventions and service startup/deployment configuration. |

A repository-wide search for HTTP server creation, listeners, framework routing
and route registrations found only the HTTP listener in `wonder-http-api.ts`.
Discord slash commands and the scheduling method named `createServer` are not
additional HTTP endpoints. GitNexus discovery found no index for Wonder; all
contract conclusions were verified against the working-tree source directly.
No production credentials, cookie contents or private `.env` values were read
for this documentation.

## Documented operations

| Method and path | Operation ID | Tag | Authentication | Response statuses |
| --- | --- | --- | --- | --- |
| `GET /health` | `getServiceHealth` | Health | Public (`security: []`) | 200, 503 |
| `POST /internal/v1/dm` | `sendDirectMessage` | Messaging | `WonderBearerAuth` | 200, 400, 401, 403, 404, 405*, 413, 502, 503 |
| `POST /internal/v1/guild-message` | `sendGuildMessage` | Messaging | `WonderBearerAuth` | 200, 400, 401, 403, 404, 405*, 413, 502, 503 |

`405*` describes the rejection of other methods on the exact messaging path.
POST itself does not produce 405. It is included with an explicit explanation
without inventing GET/PUT/DELETE operations. Other methods on `/health` return
the generic 404 instead. Unrecognized paths, query strings and trailing slashes
also return `404 {"error":"Not found"}`; they are described as routing behavior,
not added as fictitious operations.

There are no implemented HTTP 201, 429 or catch-all 500 responses. Generic
exceptions use 502. The handler maps numeric Discord codes 50278 and 50007 to
403 and 10013 to 404; other codes are not transparently forwarded. It does not
return raw Discord response bodies. Guild channel/member/role lookup failures
are caught and collapsed into the corresponding guild 404 response.

## Reusable components

The specification defines 14 schemas:

- `DiscordSnowflake`, `HealthResponse`, `EmbedField`, `DiscordEmbed`.
- `DirectMessageEmbedInput`, `MessageContent`, `DirectMessageRequest`,
  `GuildMessageRequest`.
- `MessageResponse`, `DirectMessageResponse`, `GuildMessageResponse`.
- `ErrorResponse`, `GuildMessageErrorResponse`,
  `DiscordDmUnavailableErrorResponse`.

`MessageResponse` holds common success fields. Separate DM and guild response
schemas retain `userId` versus `guildId`, `channelId` and `messageUrl`.
The three error schemas preserve the actual incompatible error shapes instead
of implying that every error includes `success` or a machine-readable code.
DM-specific tolerated falsy embed values are modeled separately from the shared
embed object. Input schemas allow extra properties, matching local validation.

There are 15 reusable response components: `HealthOnline`, `HealthOffline`,
`DirectMessageSent`, `GuildMessageSent`, `DirectMessageBadRequest`,
`GuildMessageBadRequest`, `Unauthorized`, `DirectMessageForbidden`,
`GuildMessageForbidden`, `DiscordUserNotFound`, `GuildMessageNotFound`,
`MethodNotAllowed`, `PayloadTooLarge`, `DiscordDeliveryFailed` and
`DiscordClientUnavailable`.

Other reusable components are the `NoStore` response header,
`WonderBearerAuth` security scheme and the `CannotSendToUser`, `DmUnavailable`
and `UnknownDiscordUser` examples. Every reference is local to the YAML file.
There are no external `$ref` dependencies or circular schema references.

## Authentication, authorization and environments

`WonderBearerAuth` is HTTP Bearer authentication with a static shared secret.
It has no JWT format claim. The entire header must exactly match `Bearer `
followed by the configured key, including capitalization and spacing. A byte
length check precedes `timingSafeEqual`. Only the messaging endpoints enforce
this check. No real token or token-like example value is included.

Guild sends also require explicit membership in both comma-separated allowlists
`WONDER_ALLOWED_GUILD_IDS` and `WONDER_ALLOWED_CHANNEL_IDS`. Missing or empty
lists deny all targets. Discord channel permissions, member existence and role
mention permissions are additional runtime authorization checks. DM sends have
no corresponding guild/channel allowlist. The two send operations share a key;
there are no per-client scopes or caller-specific permissions.

The only documented server is development at `http://localhost:3100`.
The HTTP class binds to `0.0.0.0` and reads `WONDER_API_PORT`; the bootstrap
environment loader requires the port and key variables. The key must have at
least 32 characters for the listener to start. The Docker `PORT` variable is
not the variable read by the HTTP listener. A production API hostname could
not be confirmed from non-sensitive service configuration and was omitted.
Unrelated external service URLs are not evidence of the Wonder API origin.

## Validation and verification results

Completed successfully:

- `npm run docs:validate`: Redocly CLI 2.88.0 accepted the OpenAPI 3.0.3 YAML
  with **zero errors and zero warnings**. This includes structural validation,
  reference resolution, unique operation IDs, component checks and validation
  of named media-type/schema examples.
- `redocly bundle`: generated a JSON bundle locally without unresolved references.
- An additional reference-graph check resolved all 82 local references,
  confirmed three unique operation IDs and found no cycles in the 14 schemas.
- `npm run typecheck`: TypeScript completed with exit code 0.
- `git diff --check`: no whitespace errors in the tracked diff.
- **74 local HTTP contract checks** exercised the existing HTTP handler and
  both real messaging services, using a temporary harness with stubbed Discord
  lookups/sends, the installed `discord.js` embed builder and a loopback-only
  ephemeral HTTP listener. Responses were compared against the specification's
  named examples, including JSON content type and cache headers.

The HTTP checks covered every named valid request example, online/offline
health, exact routing, public health, missing/case-mismatched Bearer auth,
authentication/readiness precedence, malformed/empty JSON, method rejection,
unvalidated Content-Type, all three explicit Discord code mappings, generic
upstream failures, allowlist denials, channel/member/role lookup failures,
permission failures, allowed mentions, embed defaults/timestamps, null/falsy
DM embeds, whitespace behavior, aggregate embed size and mention-expanded
content limits. Exactly 16384 bytes succeeded; 16385-byte requests returned
413 in both local endpoint checks. Nineteen sends were handled by in-memory
stubs. The real environment loader and application bootstrap were not loaded;
no Discord client login or real message send occurred. The temporary harness
and bundle live under ignored `node_modules/.cache/wonder-api-docs/`; they are
verification artifacts, not a new maintained test suite.

The lint configuration retains the recommended strict rules, with two style
exceptions: `operation-4xx-response` because the exact health operation has no
4xx branch, and `no-server-example.com` because it also rejects the requested
localhost development server. Structural, reference and example checks remain
enabled. Example validation allows unspecified properties to match the input
contract; schemas with `additionalProperties: false` still reject extra fields.

Apidog's official documentation confirms support for OpenAPI 3.0 YAML imports:
[Import OpenAPI Spec](https://docs.apidog.com/import-openapi-spec-635046m0).
Import instructions are in the README. An actual import into a user's Apidog
project was not performed. No production HTTP or live Discord request was used.

## Existing backend inconsistencies and future improvements

These findings are suggestions only; the backend was left unchanged.

| Finding | Current documented behavior | Suggested future change |
| --- | --- | --- |
| Inconsistent error envelopes | Generic/DM errors have `error`; guild service errors add `success: false`; Discord code 50278 also adds `code`. | Introduce a consistent error schema and stable machine-readable codes in a deliberate contract change. |
| DM-specific mappings in the shared handler | Guild failures can inherit DM-worded messages for numeric codes 50278/50007; the generic log also always says DM. | Scope mappings and logs to the delivery operation. |
| Duplicate success response call | The handler calls `respond(200, result)` twice. The second call is ignored by `headersSent`. | Remove the redundant call. |
| Exact raw URL matching | Query strings and trailing slashes produce 404; unsupported health methods also produce 404. | Parse the URL pathname and define a consistent method/query policy. |
| Incomplete HTTP method/auth headers | Messaging 405 has no `Allow`; 401 has no `WWW-Authenticate`. | Add appropriate headers with corresponding contract updates. |
| Content-Type is not validated | Valid JSON can succeed with `text/plain` or another declared media type. There is no 415 branch. | Decide and enforce an accepted media-type policy. |
| Different DM/guild message requirements | DM permits whitespace-only content and empty embed objects; guild requires trimmed content, a mention or specific embed content. | Align the validation intentionally if consistent behavior is desired. |
| Falsy DM embeds | With non-empty content, `null`, `false`, `0` and `""` are accepted and ignored, despite the declared TypeScript embed type. Guild validation rejects them. | Validate runtime inputs from `unknown` using explicit schemas shared with the contract. |
| Startup configuration disagreement | The HTTP class defaults the port to 3100 and can disable itself for missing keys; the environment loader requires both values before bootstrap. Docker sets a separate `PORT`. | Consolidate configuration and clearly define optional/mandatory API startup behavior. |
| Health listener starts only after ready | Before initial Discord readiness, there is no HTTP health response. Later disconnects can return 503. | Consider separating process liveness from Discord readiness when deployment requirements justify it. |
| Dependency fetch failures become 404 | Channel/member/role network or permission errors are swallowed and reported as missing resources. | Distinguish missing resources from upstream unavailability while avoiding sensitive details. |
| Generic errors all become 502 | Local unexpected exceptions and upstream delivery failures share the same generic response. | Separate internal faults from upstream failures where useful for operations. |
| Oversized-body stream handling | The catch block attempts 413 after exiting an async iterator early; Node stream destruction can affect response delivery under other transports/chunking conditions. Both local checks received 413. | Explicitly test streamed/chunked uploads and implement a predictable drain/destroy policy. |
| Retry side effects | Every successful POST sends a new Discord message; there is no idempotency mechanism. | Consider client-scoped idempotency if automatic retries are introduced. |

Additional future work could add a persistent offline HTTP contract suite and
CI execution of `npm run docs:validate`. A separate decision could version the
npm lockfile for reproducible tooling installations; the existing ignore rule
was not changed here. Direct HTTP transport is provided by Node; any deployed
TLS termination, gateway access restrictions and transport-level errors would
need separate confirmation and documentation.

## Negative cases for future contract tests

Keep these outside valid request-example collections. Use synthetic inputs and
stubbed Discord integrations when automating them.

| Case | Input/precondition | Expected result |
| --- | --- | --- |
| Invalid recipient type/shape | `discordUserId: "invalid"` with otherwise valid DM input. | 400, `{"error":"discordUserId inválido."}`. |
| DM lacks message | Only a valid `discordUserId`. | 400, `{"error":"Informe content ou embed."}`. |
| Invalid guild IDs | A non-digit channel ID with valid guild ID and content. | 400 with `success: false` and `IDs do Discord inválidos.`. |
| Guild lacks message | Valid guild/channel IDs with no content, mentions or qualifying embed content. | 400 with `success: false` and `Informe uma mensagem ou embed.`. |
| Null guild embed | Valid guild/channel/content and `embed: null`. | 400 with `success: false` and `Embed inválido.`. |
| Invalid JSON | Empty body or truncated JSON, with authorized and ready client. | 400, `{"error":"JSON inválido."}`. |
| Missing authorization | Exact messaging route without a Bearer credential. | 401, `{"error":"Unauthorized"}`, before body/readiness checks. |
| Discord offline | Valid Bearer credential, client not ready. | 503, `{"error":"Discord client unavailable"}`, before body parsing. |
| Body too large | More than 16384 bytes, authorized and ready. | Handler attempts 413, `{"error":"Payload muito grande."}`; observe connection behavior too. |
| Embed text too long | Individually valid fields whose combined text exceeds 6000 UTF-16 code units. | 400 with the operation's error envelope and `O embed ultrapassou 6000 caracteres.`. |
| Generated content too long | Content is at most 2000 units, but adding mention strings and newlines exceeds 2000, with all prior checks passing. | Guild 400 with `success: false` and `Mensagem ultrapassou 2000 caracteres.`. |
| Target not allowed | Valid guild input, but guild/channel absent from its allowlist. | Guild 403 with the corresponding allowlist error. |
| Integration failure | Stub a lookup/send failure outside explicit mappings. | 502, `{"error":"Falha ao enviar mensagem pelo Discord."}`. |

## Limits and unconfirmed behavior

- Production URL, deployed credentials, allowlist contents, effective Discord
  permissions, real guild/member existence, recipient privacy and live delivery
  were intentionally not confirmed. No real IDs or environment values appear
  in the documentation.
- The schema describes locally validated input and implemented output. Passing
  a request schema does not guarantee successful Discord delivery. Discord and
  the installed SDK can impose additional checks or fail during a send.
- The 16384-byte body limit, JavaScript UTF-16 lengths, total embed text length,
  native HTTPS URL parsing and final mention-expanded content length cannot
  all be enforced by standard OpenAPI 3.0.3 keywords. They are documented as
  explicit business rules for test assertions. Image URL schemas intentionally
  avoid a stricter `format: uri` or HTTPS regex because the backend uses the
  more permissive JavaScript URL parser.
- Generic request/transport errors generated by Node, proxies or TLS termination
  outside the application handler have no application JSON contract here.
  No unsupported 400/408/431/500 branches were invented for such infrastructure.
- Apidog import compatibility was checked through a valid self-contained
  OpenAPI file and the product's documented format support, not through a live
  Apidog project import or execution of its mock/contract-testing features.
- The specification documents existing behavior and keeps `2.0.0` aligned with
  the package version. The route namespace `v1` does not imply a package version
  of `1.0.0`, and no new HTTP version was introduced.
