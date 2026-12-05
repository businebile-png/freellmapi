/**
 * PostgreSQL schema (Drizzle ORM).
 *
 * Conventions:
 * - Better Auth tables keep the property names Better Auth expects (user,
 *   session, account, verification, rateLimit); columns are snake_case.
 * - Every business row that can come from demonstration data carries
 *   `is_demo`, so demo and real data are never mixed in the same calculation.
 * - Products, sources and competitors with `owner_id = null` belong to the
 *   shared catalogue managed by administrators; other rows are private to
 *   their owner.
 * - Money is stored in integer cents with an ISO currency code.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => ts("created_at").notNull().defaultNow();
const updatedAt = () => ts("updated_at").notNull().defaultNow();

/* ------------------------------------------------------------------ auth -- */

export const USER_ROLES = ["user", "support", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    role: text("role").$type<UserRole>().notNull().default("user"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check("user_role_valid", sql`${t.role} in ('user', 'support', 'admin')`)],
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: ts("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: ts("access_token_expires_at"),
    refreshTokenExpiresAt: ts("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: ts("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/** Better Auth rate limiter storage (shared between server instances). */
export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/* --------------------------------------------------------------- sources -- */

export const SOURCE_KINDS = ["api", "csv", "manual", "public", "demo"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export const dataSources = pgTable(
  "data_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id").references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").$type<SourceKind>().notNull(),
    /** Connector key for automated sources (see services/connectors). */
    connector: text("connector"),
    url: text("url"),
    termsUrl: text("terms_url"),
    termsNotes: text("terms_notes"),
    /** 1 (weak) to 5 (official, first-hand). */
    reliability: integer("reliability").notNull().default(3),
    isDemo: boolean("is_demo").notNull().default(false),
    lastCollectedAt: ts("last_collected_at"),
    lastRefreshedAt: ts("last_refreshed_at"),
    lastStatus: text("last_status").$type<"ok" | "error">(),
    lastError: text("last_error"),
    createdAt: createdAt(),
  },
  (t) => [
    check("source_reliability_range", sql`${t.reliability} between 1 and 5`),
    check("source_kind_valid", sql`${t.kind} in ('api', 'csv', 'manual', 'public', 'demo')`),
    index("source_owner_idx").on(t.ownerId),
  ],
);

/* -------------------------------------------------------------- products -- */

export const RISK_FLAGS = ["regulated", "fragile", "ip_sensitive", "seasonal", "bulky"] as const;
export type RiskFlag = (typeof RISK_FLAGS)[number];

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id").references(() => user.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    category: text("category").notNull(),
    description: text("description"),
    /** Wikipedia article for the public-interest connector, e.g. "fr:Gourde". */
    wikipediaArticle: text("wikipedia_article"),
    /** Search query for marketplace connectors. */
    searchQuery: text("search_query"),
    riskFlags: text("risk_flags").array().$type<RiskFlag[]>().notNull().default(sql`'{}'::text[]`),
    isDemo: boolean("is_demo").notNull().default(false),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("product_owner_idx").on(t.ownerId), index("product_category_idx").on(t.category)],
);

export const METRIC_KINDS = [
  "search_interest",
  "demand_index",
  "wiki_pageviews",
  "news_volume",
  "price",
  "review_count",
  "rating",
  "seller_count",
  "listing_count",
] as const;
export type MetricKind = (typeof METRIC_KINDS)[number];

export const productMetrics = pgTable(
  "product_metrics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => dataSources.id, { onDelete: "restrict" }),
    metric: text("metric").$type<MetricKind>().notNull(),
    /** Prices are stored in cents; other metrics in their natural unit. */
    value: doublePrecision("value").notNull(),
    currency: text("currency"),
    observedOn: date("observed_on", { mode: "string" }).notNull(),
    collectedAt: ts("collected_at").notNull().defaultNow(),
    isDemo: boolean("is_demo").notNull().default(false),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  },
  (t) => [
    uniqueIndex("metric_point_unique").on(t.productId, t.sourceId, t.metric, t.observedOn),
    index("metric_series_idx").on(t.productId, t.metric, t.observedOn),
  ],
);

/* ----------------------------------------------------------- competitors -- */

export const competitors = pgTable(
  "competitors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id").references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    website: text("website"),
    notes: text("notes"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("competitor_owner_idx").on(t.ownerId)],
);

export const competitorOffers = pgTable(
  "competitor_offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    competitorId: uuid("competitor_id")
      .notNull()
      .references(() => competitors.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => dataSources.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    url: text("url"),
    priceCents: integer("price_cents"),
    currency: text("currency").notNull().default("EUR"),
    rating: doublePrecision("rating"),
    reviewCount: integer("review_count"),
    observedOn: date("observed_on", { mode: "string" }).notNull(),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("offer_product_idx").on(t.productId, t.observedOn),
    index("offer_competitor_idx").on(t.competitorId),
    check("offer_rating_range", sql`${t.rating} is null or (${t.rating} >= 0 and ${t.rating} <= 5)`),
    check("offer_price_positive", sql`${t.priceCents} is null or ${t.priceCents} >= 0`),
  ],
);

/* ---------------------------------------------------------------- scores -- */

export const scoreSnapshots = pgTable(
  "score_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    total: integer("total").notNull(),
    /** Full ScoreResult (criteria, factors, missing data, penalties). */
    breakdown: jsonb("breakdown").notNull(),
    trendStatus: text("trend_status").notNull(),
    confidence: doublePrecision("confidence").notNull(),
    capped: boolean("capped").notNull().default(false),
    algorithmVersion: text("algorithm_version").notNull(),
    inputsHash: text("inputs_hash").notNull(),
    computedAt: ts("computed_at").notNull().defaultNow(),
  },
  (t) => [index("score_product_idx").on(t.productId, t.computedAt)],
);

/* ------------------------------------------------- favourites, watchlist -- */

export const favorites = pgTable(
  "favorites",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] })],
);

export const watchlistItems = pgTable(
  "watchlist_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    note: text("note"),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("watchlist_user_product").on(t.userId, t.productId)],
);

export const WATCHLIST_EVENT_KINDS = ["added", "removed", "note", "comment", "moved"] as const;
export type WatchlistEventKind = (typeof WATCHLIST_EVENT_KINDS)[number];

export const watchlistEvents = pgTable(
  "watchlist_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    kind: text("kind").$type<WatchlistEventKind>().notNull(),
    body: text("body"),
    createdAt: createdAt(),
  },
  (t) => [index("watchlist_event_idx").on(t.userId, t.productId, t.createdAt)],
);

export const productViews = pgTable(
  "product_views",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    viewedAt: ts("viewed_at").notNull().defaultNow(),
  },
  (t) => [index("product_view_idx").on(t.userId, t.viewedAt)],
);

export const comparisons = pgTable(
  "comparisons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    productIds: uuid("product_ids").array().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("comparison_user_idx").on(t.userId),
    check("comparison_size", sql`cardinality(${t.productIds}) between 2 and 5`),
  ],
);

/* ---------------------------------------------------------------- alerts -- */

export const ALERT_KINDS = [
  "score_above",
  "score_below",
  "trend_change",
  "price_change",
  "new_data",
  "billing",
] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

export const alertRules = pgTable(
  "alert_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "cascade" }),
    kind: text("kind").$type<AlertKind>().notNull(),
    threshold: doublePrecision("threshold"),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("alert_rule_user_idx").on(t.userId)],
);

export const alerts = pgTable(
  "alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "cascade" }),
    ruleId: uuid("rule_id").references(() => alertRules.id, { onDelete: "set null" }),
    kind: text("kind").$type<AlertKind>().notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    /** Prevents the same event from creating two alerts. */
    dedupeKey: text("dedupe_key").notNull(),
    readAt: ts("read_at"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("alert_dedupe").on(t.userId, t.dedupeKey),
    index("alert_user_idx").on(t.userId, t.createdAt),
  ],
);

export const notificationPreferences = pgTable("notification_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  score: boolean("score").notNull().default(true),
  trend: boolean("trend").notNull().default(true),
  price: boolean("price").notNull().default(true),
  newData: boolean("new_data").notNull().default(false),
  billing: boolean("billing").notNull().default(true),
  updatedAt: updatedAt(),
});

/* ------------------------------------------------------------ AI analyst -- */

export const aiAnalyses = pgTable(
  "ai_analyses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    mode: text("mode").$type<"deterministic" | "generative">().notNull(),
    model: text("model"),
    content: jsonb("content").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("ai_analysis_idx").on(t.userId, t.productId, t.createdAt)],
);

/* ------------------------------------------------- imports, jobs, cache -- */

export const importJobs = pgTable(
  "import_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    kind: text("kind").notNull(),
    fileName: text("file_name"),
    status: text("status").$type<"succeeded" | "partial" | "failed">().notNull(),
    rowsTotal: integer("rows_total").notNull().default(0),
    rowsImported: integer("rows_imported").notNull().default(0),
    rowsRejected: integer("rows_rejected").notNull().default(0),
    errors: jsonb("errors").$type<{ row: number; message: string }[]>().notNull().default([]),
    createdAt: createdAt(),
  },
  (t) => [index("import_job_user_idx").on(t.userId, t.createdAt)],
);

export const JOB_STATUSES = ["running", "succeeded", "failed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const jobRuns = pgTable(
  "job_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    job: text("job").notNull(),
    status: text("status").$type<JobStatus>().notNull(),
    attempt: integer("attempt").notNull().default(1),
    maxAttempts: integer("max_attempts").notNull().default(3),
    triggeredBy: text("triggered_by").notNull(),
    /** First run of a retry chain; null for the first attempt itself. */
    retryOf: uuid("retry_of"),
    startedAt: ts("started_at").notNull().defaultNow(),
    finishedAt: ts("finished_at"),
    durationMs: integer("duration_ms"),
    result: jsonb("result"),
    error: text("error"),
  },
  (t) => [index("job_run_idx").on(t.job, t.startedAt)],
);

export const apiCache = pgTable("api_cache", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  fetchedAt: ts("fetched_at").notNull().defaultNow(),
  expiresAt: ts("expires_at").notNull(),
});

export const exportsLog = pgTable(
  "exports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    format: text("format").$type<"csv" | "pdf">().notNull(),
    target: text("target").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("export_user_idx").on(t.userId, t.createdAt)],
);

/* --------------------------------------------------------------- billing -- */

export const SUBSCRIPTION_STATUSES = [
  "none",
  "pending",
  "active",
  "expired",
  "cancelled",
  "suspended",
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** Cached billing state per user. Access checks recompute from access_grants. */
export const subscriptions = pgTable("subscriptions", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  status: text("status").$type<SubscriptionStatus>().notNull().default("none"),
  currentPeriodStart: ts("current_period_start"),
  currentPeriodEnd: ts("current_period_end"),
  suspendedAt: ts("suspended_at"),
  suspendedReason: text("suspended_reason"),
  updatedAt: updatedAt(),
});

export const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PAYMENT_REVIEW_STATUSES = ["awaiting_account", "needs_review", "activated", "rejected", "none"] as const;
export type PaymentReviewStatus = (typeof PAYMENT_REVIEW_STATUSES)[number];

export type OfferSnapshot = {
  code: string;
  name: string;
  priceCents: number;
  currency: string;
  durationDays: number;
  autoRenew: false;
};

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").$type<"beacons" | "manual">().notNull(),
    providerOrderId: text("provider_order_id").notNull(),
    buyerEmail: text("buyer_email").notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull(),
    status: text("status").$type<PaymentStatus>().notNull(),
    reviewStatus: text("review_status").$type<PaymentReviewStatus>().notNull().default("none"),
    reviewReason: text("review_reason"),
    /** Offer terms frozen at purchase time: later price changes never alter them. */
    offerSnapshot: jsonb("offer_snapshot").$type<OfferSnapshot>().notNull(),
    purchasedAt: ts("purchased_at").notNull(),
    verifiedAt: ts("verified_at"),
    verifiedBy: text("verified_by").references(() => user.id, { onDelete: "set null" }),
    verificationMethod: text("verification_method").$type<"admin_manual" | "connector_import">(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("payment_provider_order").on(t.provider, t.providerOrderId),
    index("payment_email_idx").on(t.buyerEmail),
    index("payment_user_idx").on(t.userId),
    check("payment_amount_positive", sql`${t.amountCents} > 0`),
    check("payment_status_valid", sql`${t.status} in ('pending', 'paid', 'failed', 'refunded')`),
  ],
);

export const accessGrants = pgTable(
  "access_grants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    paymentId: uuid("payment_id")
      .notNull()
      .unique()
      .references(() => payments.id, { onDelete: "restrict" }),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at").notNull(),
    revokedAt: ts("revoked_at"),
    revokedReason: text("revoked_reason"),
    createdAt: createdAt(),
  },
  (t) => [
    index("grant_user_idx").on(t.userId, t.endsAt),
    check("grant_period_valid", sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

export const subscriptionEvents = pgTable(
  "subscription_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    fromStatus: text("from_status").$type<SubscriptionStatus>(),
    toStatus: text("to_status").$type<SubscriptionStatus>(),
    paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "set null" }),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("subscription_event_idx").on(t.userId, t.createdAt)],
);

/* ------------------------------------------------------- audit, contact -- */

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    actorRole: text("actor_role"),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("audit_created_idx").on(t.createdAt), index("audit_target_idx").on(t.targetType, t.targetId)],
);

export const contactMessages = pgTable(
  "contact_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    subject: text("subject").notNull(),
    message: text("message").notNull(),
    status: text("status").$type<"new" | "handled">().notNull().default("new"),
    handledAt: ts("handled_at"),
    handledBy: text("handled_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("contact_created_idx").on(t.createdAt)],
);

/** Fixed-window counters for application rate limits (contact form, AI, exports). */
export const rateLimitBuckets = pgTable("rate_limit_buckets", {
  key: text("key").primaryKey(),
  windowStart: ts("window_start").notNull(),
  count: integer("count").notNull(),
});
