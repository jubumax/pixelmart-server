# PixelMart Server

Backend REST API for **PixelMart**, a multi-vendor digital product marketplace where independent creators publish and sell digital assets (UI kits, templates, source code, graphics, e-books, etc.) and buyers discover, purchase, review, and securely download them.

## Live URL
- **Server:** https://pixelmart-server-jubumax.vercel.app
- **Client:** https://pixelmart-client-jubumax.vercel.app

## Key Features

- **Modular Express 5 + MongoDB Architecture** (no Mongoose bloat, native MongoDB driver with cached client & indexes).
- **Better Auth JWT Verification (JWKS)**: Verifies JWTs signed by Better Auth using `jose` and never trusts client-supplied roles or IDs.
- **Strict Role-Based Access Control (RBAC)**: `verifyToken`, `verifyAdmin`, `verifySeller`, `verifyBuyer`, and ownership checks. Blocked users receive `403` on all protected endpoints.
- **Server-Side Search, Filtering, Sorting & Pagination**: Combined MongoDB queries with URL-driven filters and sorting (`newest`, `price-asc`, `price-desc`, `popular`).
- **Private Digital Asset Storage (Supabase)**: Sellers upload via short-lived signed URLs; buyers receive 10-minute signed download URLs only after verified payment.
- **Stripe Payment Processing**: Checkout session creation, raw-body webhook signature verification, idempotent order confirmation, and instant session verification endpoint.
- **Verified-Purchase Reviews & Ratings**: Only verified buyers can review (no duplicates, no self-reviews); product `averageRating` & `reviewCount` recalculated via MongoDB aggregation. Admin moderation requires a reason.
- **MongoDB Aggregation Pipelines**: Real-time statistics and chart series for Buyer, Seller (10% commission / 90% net), and Admin dashboards.
- **Gemini AI Product Recommendations**: Server-side Google Gemini integration grounded in approved marketplace catalog products.
- **Optional Features (strictly preserving the 6-collection design)**:
  - **Wishlist** (embedded `wishlist` array on `user` documents).
  - **Product Comparison** (`/products/compare?ids=...`, up to 3 products).
  - **Coupons & Discounts** (embedded in a single system document in `categories`, validated server-side with expiry, usage limits, per-buyer uniqueness, and minimum order amount).

## How Better Auth JWT Verification Works

1. Users sign in on the Next.js client via **Better Auth** (MongoDB adapter + `jwt` plugin).
2. The client calls Better Auth's token endpoint to obtain a short-lived signed JWT and sends it in the `Authorization: Bearer <token>` header.
3. `src/middlewares/verifyToken.js`:
   - Extracts the Bearer token (returns `401 TOKEN_MISSING` if absent).
   - Verifies signature, `issuer`, `audience`, and expiration against Better Auth's public JWKS endpoint (`${AUTH_BASE_URL}/api/auth/jwks`) using `jose`'s `createRemoteJWKSet` + `jwtVerify` (returns `401 TOKEN_EXPIRED` or `401 TOKEN_INVALID` on failure, or `503 AUTH_UNAVAILABLE` if the JWKS endpoint cannot be reached).
   - Loads the live user record from MongoDB by `payload.sub` (`401 USER_NOT_FOUND` if it no longer exists) — **ignoring any role claim inside the token** so role changes and account blocks take effect immediately.
   - Rejects blocked users with `403 ACCOUNT_BLOCKED`.
   - Attaches `req.user` (`id`, `name`, `email`, `role`, `status`) for downstream middleware. `verifyAdmin`, `verifySeller` and `verifyBuyer` return `403 FORBIDDEN_ROLE` if the role does not match.

## Scripts

```bash
npm install
npm run dev                   # start dev server with nodemon
npm start                     # start production server
npm run db:indexes            # create MongoDB indexes
npm run seed:categories       # seed default categories
npm run seed:products         # seed sample products
```

## NPM Packages Used

- `express` — HTTP server & routing (v5)
- `mongodb` — Official MongoDB driver
- `jose` — JWT & remote JWKS signature verification
- `stripe` — Stripe checkout & webhook verification
- `@supabase/supabase-js` — Private digital file storage & signed URLs
- `cors` — Origin-restricted CORS middleware
- `dotenv` — Environment variable loading
- `nodemon` *(dev)* — Hot reload during development

---

© 2026 PixelMart — [@jubumax](https://www.linkedin.com/in/jubumax) • All rights reserved