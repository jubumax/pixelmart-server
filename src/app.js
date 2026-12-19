import express from "express";
import cors from "cors";
import { corsOptions } from "./config/cors.js";
import routes from "./routes/index.js";
import { notFound } from "./middlewares/notFound.js";
import { errorHandler } from "./middlewares/errorHandler.js";

const app = express();

app.use(cors(corsOptions));
app.use(express.json({ limit: "1mb" }));

app.use(routes);
app.use(notFound);
app.use(errorHandler);

export default app;