# WonderBot
Discord Bot

## HTTP API documentation

The version-controlled [OpenAPI 3.0.3 specification](docs/openapi.yaml) describes
the implemented HTTP API. The document version follows `package.json` (currently
`2.0.0`); the existing messaging route namespace remains `/internal/v1`.
See the [API implementation review](docs/api-review.md) for source references,
contract limitations, negative test cases and suggested backend improvements.

### Validate the specification

Use npm, as in the application and Docker build. With Node.js 22.12 or later
and npm 10 or later:

```sh
npm install
npm run docs:validate
```

The development dependency `@redocly/cli` is pinned to `2.88.0`.
[`redocly.yaml`](redocly.yaml) uses the recommended strict ruleset and validates
references, structure, operation IDs, schemas and examples. The generic
requirement for a 4xx response is disabled because the exact health operation
has none. The example/localhost server rule is disabled to keep the requested
development URL without inventing a production address. Unknown request
properties remain allowed, matching the backend.
The existing repository convention ignores `package-lock.json`; this change
keeps that convention. Validation does not start the bot, load `.env`, require
Discord credentials, or send messages.

### Import into Apidog

1. Validate `docs/openapi.yaml` locally.
2. In the target Apidog project, open **Settings > Import Data**, choose
   **OpenAPI/Swagger**, and upload `docs/openapi.yaml` as a YAML file.
3. Preview the import and check the `Health` and `Messaging` groups, all three
   operations, reusable schemas, examples and response status codes.
4. Keep the security scheme named `WonderBearerAuth`. Set its Bearer token
   privately using your local environment or secret store. The health operation
   explicitly requires no authentication. The credential is a static key,
   not a JWT.
5. Use `http://localhost:3100` for the development server when the application
   is configured with `WONDER_API_PORT=3100`. No production server is included
   because a service URL could not be confirmed from non-sensitive configuration.
6. For subsequent imports, review Apidog's merge/overwrite preview before
   applying it to existing designs or test cases.

Apidog accepts OpenAPI 3.0 YAML files; see the official
[OpenAPI import guide](https://docs.apidog.com/import-openapi-spec-635046m0).
No Swagger UI or public documentation route is installed by this project.

### API design, mocks and contract tests

Use the named request and response examples for API design and mock responses.
Invalid payloads are documented separately in operation descriptions and the
review document so every example in a valid media-type examples collection
conforms to its schema. Mock responses demonstrate shapes; they do not implement
Discord permissions, allowlists, membership, readiness or delivery.

When adding automated contract tests, assert status codes, JSON bodies and
`Cache-Control: no-store`. Test shared errors separately from guild service
errors: only guild service errors include `success: false`, except for the
special shared `DISCORD_DM_UNAVAILABLE` response. Include business assertions
for UTF-16 lengths, aggregate embed text, HTTPS URL parsing and mention-expanded
content, which OpenAPI cannot fully enforce. Follow the negative cases in
`docs/api-review.md`; use stubbed Discord clients for offline integration tests.
Live messaging requests have real delivery side effects and no idempotency key.

### Keep the contract current

Update `docs/openapi.yaml` in the same change as any modification to HTTP routes,
methods, authentication, validation, DTOs, response fields, error mappings,
status codes, business rules, or HTTP environment configuration. Check
`src/app/wonder-http-api.ts` and both services under
`src/modules/integrations/services/` as the source of truth. Changes to Discord
commands alone do not add HTTP operations.

Keep `info.version` aligned with `package.json` when the project version changes;
do not infer a new route version from that field. Refresh synthetic examples,
run `npm run docs:validate`, and review the contract diff before merging and
reimporting into Apidog. Keep credentials, real Discord IDs and environment
values out of specifications and exported test collections. Add production
servers only when their public service URLs have been confirmed.
