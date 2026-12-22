import express from "express";
import cors from "cors";
import { corsOptions } from "./config/cors.js";
import routes from "./routes/index.js";
import { notFound } from "./middlewares/notFound.js";
import { errorHandler } from "./middlewares/errorHandler.js";

const app = express();

app.use(cors(corsOptions));

// Stripe webhook requires the raw request body for signature verification
app.use(
    "/payments/webhook",
    express.raw({ type: "application/json", limit: "2mb" })
);

app.use(express.json({ limit: "1mb" }));

app.use(routes);
app.use(notFound);
app.use(errorHandler);

export default app;
