// Static OpenAPI document configuration for the VMS backend API: info, servers,
// tags and security schemes. Mirrors the shape of Zega's src/server/api/openapi.ts.
// The paths/components are generated from the zod @vms/contracts schemas and the
// controllers' routes by build.mjs.

export const OPENAPI_INFO = {
  title: "AATC VMS API",
  // version is injected at generation time from the repo's release version.
  version: "0.0.0",
  description: [
    "REST API for the **AATC Visitor Management System** — a security-first,",
    "event-driven NestJS backend. Request and response shapes are generated from",
    "the shared `@vms/contracts` zod schemas, the single source of truth.",
    "",
    "**Base URL.** Locally `http://localhost:4000`; in AWS `https://api.<domain>`.",
    "There is no global path prefix or version segment.",
    "",
    "**Authentication.** `POST /auth/login` returns an access token and a rotating",
    "refresh token. Send `Authorization: Bearer <accessToken>` on every route",
    "except those marked public. When the access token expires (`401`), call",
    "`POST /auth/refresh` to rotate it — reusing a spent refresh token revokes the",
    "whole token family.",
    "",
    "**Authorization.** Routes may require permissions (`resource:action` keys such",
    "as `visit:approve`); a missing permission returns `403` and is written to the",
    "audit log. Some routes also check ownership and return `404` (not `403`) for a",
    "visit or alert you may not see, so its existence is not leaked.",
    "",
    "**Errors** use an RFC 7807-style body:",
    '`{ "type", "title", "status", "detail" }`. Validation failures return `400`',
    "with the problems in `detail`.",
    "",
    "**Headers.** Send `x-correlation-id` to trace a request through logs and the",
    "audit trail (one is generated if absent), and `x-locale` (`en`, `fr`, `ar`) to",
    "localise error messages.",
  ].join("\n"),
};

export const SERVERS = [
  { url: "http://localhost:4000", description: "Local development" },
  {
    url: "https://api.{domain}",
    description: "AWS deployment",
    variables: { domain: { default: "example.org" } },
  },
];

export const SECURITY_SCHEMES = {
  bearerAuth: {
    type: "http",
    scheme: "bearer",
    bearerFormat: "JWT",
    description:
      "Short-lived access token from POST /auth/login or POST /auth/refresh.",
  },
};

// Applied as the default security requirement for every operation; public
// operations override this with `security: []`.
export const GLOBAL_SECURITY = [{ bearerAuth: [] }];

// Controller class name -> human tag. Keeps the Scalar sidebar grouped the same
// way the backend modules are.
export const CONTROLLER_TAG = {
  AppController: "Health",
  AuthController: "Auth",
  UsersController: "Users & identity",
  VisitsController: "Visits",
  VisitorPassesController: "Visitor passes",
  AccessCardsController: "Access cards",
  RfidCardsController: "RFID cards",
  AlertsController: "Alerts",
  NotesController: "Notes",
  NotificationsController: "Notifications",
  InboxController: "Inbox",
  InsightsController: "Insights",
  StaffController: "Staff",
  ConsentController: "Consent",
  AuditTrailController: "Audit trail",
  DeskQrController: "Desk QR",
  GateKioskController: "Gate kiosk",
  GateController: "Gate (public)",
  PublicRegistrationController: "Public registration",
};

// Tag metadata + sidebar order.
export const TAGS = [
  { name: "Health", description: "Liveness and readiness." },
  {
    name: "Auth",
    description: "Login, token rotation, role switching and passwords.",
  },
  {
    name: "Users & identity",
    description: "Users, roles, hosts and the current profile.",
  },
  { name: "Visits", description: "Visit requests and their full lifecycle." },
  {
    name: "Visitor passes",
    description: "Printed visitor passes: issue, record, retire.",
  },
  { name: "Access cards", description: "Access card options." },
  { name: "RFID cards", description: "RFID card inventory and assignments." },
  { name: "Alerts", description: "Security alerts raised against visits." },
  { name: "Notes", description: "Notes attached to visits." },
  {
    name: "Notifications",
    description: "In-app notifications and read state.",
  },
  { name: "Inbox", description: "The unified reviewer inbox." },
  {
    name: "Insights",
    description: "Dashboards, analytics, history and visitor insights.",
  },
  { name: "Staff", description: "Staff dashboard and activity feed." },
  { name: "Consent", description: "Marketing/communication consent register." },
  {
    name: "Audit trail",
    description: "Tamper-evident, append-only audit log.",
  },
  { name: "Desk QR", description: "VMC desk self-registration QR link." },
  { name: "Gate kiosk", description: "Gate kiosk QR link management." },
  { name: "Gate (public)", description: "Public gate verification by token." },
  {
    name: "Public registration",
    description: "Public desk-QR self-registration by token.",
  },
];
