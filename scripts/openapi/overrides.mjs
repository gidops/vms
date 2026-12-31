// Per-route response metadata, keyed by "METHOD /path" (OpenAPI-style path with
// {param} placeholders). Request bodies and query params are derived
// automatically from the controllers' ZodValidationPipe schemas; this file only
// supplies response shapes and the few special cases that cannot be inferred.
//
// `res` forms understood by build.mjs:
//   "SchemaName"          -> $ref to that @vms/contracts component
//   "paginated:Schema"    -> { items: Schema[], page, pageSize, total, totalPages }
//   "array:Schema"        -> Schema[]
//   204                   -> 204 No Content
//   "download"            -> binary/CSV file download
//   { json: {..} }        -> inline JSON schema
// `status` overrides the success status code. `summary`/`description` override
// the text derived from docs/api.md + the handler name.

const tokens = { type: "string", description: "Access and refresh tokens." };
const authResult = {
  type: "object",
  properties: {
    user: { type: "object", description: "The signed-in user profile." },
    tokens: {
      type: "object",
      properties: {
        accessToken: { type: "string" },
        expiresIn: { type: "integer", example: 3600 },
        tokenType: { type: "string", example: "Bearer" },
      },
    },
    refreshToken: {
      type: "string",
      description: "Opaque rotating refresh token.",
    },
  },
};

export const ROUTE_OVERRIDES = {
  // Health
  "GET /health": {
    res: {
      json: {
        type: "object",
        properties: {
          status: { type: "string", example: "ok" },
          database: { type: "string", enum: ["connected", "disconnected"] },
          error: { type: "string" },
          timestamp: { type: "string", format: "date-time" },
        },
      },
    },
  },

  // Auth
  "POST /auth/login": { res: { json: authResult } },
  "POST /auth/signup": { res: { json: authResult }, status: 201 },
  "GET /auth/signup-available": {
    res: {
      json: { type: "object", properties: { available: { type: "boolean" } } },
    },
  },
  "POST /auth/refresh": { res: { json: authResult } },
  "POST /auth/switch-role": { res: { json: authResult } },
  "POST /auth/change-password": { res: 204 },
  "POST /auth/logout": { res: 204 },
  "POST /auth/reset-password": {
    res: 204,
    summary: "Request a password-reset link",
  },
  "POST /auth/reset-password/validate": {
    res: {
      json: { type: "object", properties: { valid: { type: "boolean" } } },
    },
  },

  // Users & identity
  "GET /users": { res: "paginated:UserListItem" },
  "POST /users": { res: "UserDetail", status: 201 },
  "GET /users/{id}": { res: "UserDetail" },
  "PATCH /users/{id}": { res: "UserDetail" },
  "DELETE /users/{id}": { res: 204 },
  "PATCH /users/{id}/roles": { res: "UserDetail" },
  "PATCH /users/{id}/status": { res: "UserDetail" },
  "GET /users/me": { res: "UserProfile" },
  "PATCH /users/me": { res: "UserProfile" },
  "PUT /users/me/avatar": { res: "UserProfile" },
  "POST /users/me/avatar/presign": { res: "PresignResult" },
  "POST /users/{id}/password-reset": {
    res: "PresignResult",
    summary: "Issue a password-reset link for a user",
  },
  "GET /users/me/sessions": { res: "array:LoginActivityItem" },
  "GET /hosts": { res: "array:HostOption" },
  "GET /roles": { res: "array:Role" },

  // Visits
  "GET /visits": { res: "paginated:VisitListItem" },
  "POST /visits": { res: "array:Visit", status: 201 },
  "GET /visits/{id}": { res: "VisitRequestDetail" },
  "PATCH /visits/{id}": { res: "VisitRequestDetail" },
  "POST /visits/{id}/approve": { res: "VisitRequestDetail" },
  "POST /visits/{id}/deny": { res: "VisitRequestDetail" },
  "POST /visits/{id}/cancel": { res: "VisitRequestDetail" },
  "POST /visits/{id}/flag": { res: "VisitRequestDetail" },
  "POST /visits/{id}/request-info": { res: "VisitRequestDetail" },
  "POST /visits/{id}/resubmit": { res: "VisitRequestDetail" },
  "POST /visits/{id}/resend-code": { res: 200 },
  "POST /visits/{id}/rating": { res: 200 },
  "POST /visits/{id}/check-in": { res: "VisitRequestDetail" },
  "POST /visits/{id}/check-out": { res: "VisitRequestDetail" },
  "POST /visits/bulk-approve": {
    res: {
      json: { type: "object", properties: { updated: { type: "integer" } } },
    },
  },
  "POST /visits/bulk-deny": {
    res: {
      json: { type: "object", properties: { updated: { type: "integer" } } },
    },
  },
  "GET /visits/{id}/notifications": { res: "array:NotificationDelivery" },
  "POST /visits/{id}/notifications/{notificationId}/retry": {
    res: "NotificationDelivery",
  },
  "GET /visits/evacuation-roll": { res: "EvacuationRoll" },
  "GET /visits/export": {
    res: "download",
    summary: "Export visits as CSV or Excel",
  },

  // Visitor passes
  "GET /visitor-passes": { res: "paginated:VisitorPassItem" },
  "GET /visitor-passes/{id}": { res: "VisitorPassDetail" },
  "POST /visitor-passes/{id}/reactivate": { res: "VisitorPassDetail" },
  "POST /visitor-passes/{id}/retire": { res: "VisitorPassDetail" },
  "POST /visitor-passes/batches": { res: "CreatePassesResult", status: 201 },
  "GET /visitor-passes/demand": { res: "array:PassDemandRow" },
  "POST /visitor-passes/printed": { res: 200 },
  "POST /visitor-passes/record": { res: "RecordPassesResult" },
  "GET /visitor-passes/summary": { res: "VisitorPassSummary" },

  // Access cards
  "GET /access-cards": { res: "array:AccessCardOption" },

  // RFID cards
  "GET /rfid-cards": { res: "paginated:RfidCardItem" },
  "POST /rfid-cards/{id}/status": { res: "RfidCardItem" },
  "GET /rfid-cards/assignments": { res: "paginated:RfidAssignmentItem" },
  "POST /rfid-cards/assignments": { res: "RfidAssignmentDetail", status: 201 },
  "GET /rfid-cards/assignments/{id}": { res: "RfidAssignmentDetail" },
  "PATCH /rfid-cards/assignments/{id}": { res: "RfidAssignmentDetail" },
  "POST /rfid-cards/assignments/{id}/close": { res: "RfidAssignmentDetail" },
  "POST /rfid-cards/assignments/{id}/printed": { res: "RfidAssignmentDetail" },
  "POST /rfid-cards/photos/presign": { res: "PresignResult" },

  // Alerts
  "GET /alerts/{id}": { res: "AlertWithVisitor" },
  "PATCH /alerts/{id}": { res: "AlertWithVisitor" },

  // Notes
  "POST /notes": { res: "Note", status: 201 },

  // Notifications
  "GET /notifications": { res: "paginated:NotificationItem" },
  "PATCH /notifications/{id}/read": { res: "NotificationItem" },
  "POST /notifications/read-all": { res: 204 },

  // Inbox
  "GET /inbox": { res: "paginated:InboxItem" },
  "POST /inbox/seen": { res: 204 },
  "GET /inbox/unread-count": { res: "InboxUnreadCount" },

  // Insights
  "GET /insights/overview": {
    res: {
      json: { type: "object", description: "Overview dashboard figures." },
    },
  },
  "GET /insights/analytics": { res: "InsightsAnalytics" },
  "GET /insights/history": { res: "paginated:VisitListItem" },
  "GET /insights/visitors": { res: "paginated:InsightsVisitorItem" },
  "GET /insights/visitors/{id}": { res: "InsightsVisitorDetail" },

  // Staff
  "GET /staff/activity-feed": { res: "paginated:StaffActivityItem" },
  "GET /staff/dashboard/stats": { res: "StaffDashboardStats" },

  // Consent
  "GET /consent/opt-ins": { res: "paginated:OptInItem" },
  "GET /consent/opt-ins.csv": {
    res: "download",
    summary: "Export consented people as CSV",
  },
  "POST /consent/withdraw": { res: "WithdrawConsentResult" },
  "POST /consent/grant": { res: "GrantConsentResult" },

  // Audit trail
  "GET /audit": { res: "paginated:AuditItem" },
  "GET /audit/export.csv": {
    res: "download",
    summary: "Export the filtered audit log as CSV",
  },

  // Desk QR
  "GET /desk-qr": { res: "DeskQrView" },
  "POST /desk-qr": { res: "DeskQrView" },
  "POST /desk-qr/rotate": { res: "DeskQrView" },
  "POST /desk-qr/enable": { res: "DeskQrView" },
  "POST /desk-qr/disable": { res: "DeskQrView" },
  "GET /desk-qr/qr.png": { res: "png", summary: "Desk QR code as a PNG image" },

  // Gate kiosk
  "GET /gate-kiosk": { res: "GateKioskView" },
  "POST /gate-kiosk": { res: "GateKioskView" },
  "POST /gate-kiosk/rotate": { res: "GateKioskView" },
  "POST /gate-kiosk/enable": { res: "GateKioskView" },
  "POST /gate-kiosk/disable": { res: "GateKioskView" },
  "GET /gate-kiosk/qr.png": {
    res: "png",
    summary: "Gate kiosk QR code as a PNG image",
  },

  // Gate (public)
  "GET /public/gate/{token}": { res: "GateVisitSummary", public: true },
  "POST /public/gate/{token}/verify": { res: "GateVerifyResult", public: true },

  // Public registration
  "GET /public/desk-qr/{token}": { res: "DeskQrFormSession", public: true },
  "GET /public/desk-qr/{token}/hosts": {
    res: "array:PublicHostOption",
    public: true,
  },
  "POST /public/desk-qr/{token}/registrations": {
    res: "PublicRegistrationResult",
    status: 201,
    public: true,
  },
};

// Controller-local query schemas the static extractor cannot resolve from
// @vms/contracts (defined inline in the controller file). Describe them here.
export const LOCAL_QUERY_PARAMS = {
  PngQuery: [
    {
      name: "size",
      in: "query",
      required: false,
      schema: { type: "integer", minimum: 256, maximum: 2048, default: 1024 },
      description: "PNG size in pixels.",
    },
  ],
};
